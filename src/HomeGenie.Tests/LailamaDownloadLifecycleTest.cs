using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Xml.Linq;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Newtonsoft.Json;
using NUnit.Framework;

namespace HomeGenie.Tests
{
    [TestFixture]
    public class LailamaDownloadLifecycleTest
    {
        private MethodInfo probe;
        private Type downloadType;

        [OneTimeSetUp]
        public void CompileShippedDownloadLoop()
        {
            var root = new DirectoryInfo(TestContext.CurrentContext.TestDirectory);
            while (root != null && !File.Exists(Path.Combine(root.FullName, "HomeGenie.sln")))
                root = root.Parent;
            Assert.That(root, Is.Not.Null);
            var path = Path.Combine(root.FullName, "assets/build/all/data/packages/homegenie/homegenie-ml-ai/programs.xml");
            var program = XDocument.Load(path).Root.Elements("ProgramBlock")
                .Single(p => (string)p.Element("Address") == "940");
            var source = program.Element("ScriptSource").Value;
            var context = program.Element("ScriptContext").Value;
            var start = source.IndexOf("while (Program.IsRunning && !reconfigureRequired && !download.Tick())", StringComparison.Ordinal);
            var end = source.IndexOf("// --- 4. LLM ENGINE INITIALIZATION", start, StringComparison.Ordinal);
            var block = source.Substring(start, end - start);
            var helper = context[context.IndexOf("public sealed class LailamaModelDownload", StringComparison.Ordinal)
                ..context.IndexOf("public class ModelInfo", StringComparison.Ordinal)];
            var code = $$$"""
using System;
using System.IO;
using System.Collections.Generic;
using System.Globalization;
using System.Text.RegularExpressions;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
{{{helper}}}
public static class DownloadProbe {
 public static int[] Run(string scenario) {
  var frames=scenario.Split(','); int frameIndex=0, pauses=0, calls=0, initialized=0;
  Func<string[]> frame=()=>frames[frameIndex].Split(':');
  var Program=new FakeProgram(()=>frame()[0]!="Stopped");
  var download=new LailamaModelDownload("", "model.gguf", "model.gguf", (route,path)=>{
    calls++;
    if(frame()[0]=="Unavailable")return null;
    if(frame()[0]=="Empty")return " ";
    if(frame()[0]=="Malformed")return "{";
    if(frame()[0]=="Scalar")return "null";
    return JsonConvert.SerializeObject(new {
    Success=true, Data=frame()[0]=="Missing" ? null : new {
     Status=frame()[0],ProgressPercentage=double.Parse(frame()[1],CultureInfo.InvariantCulture),
     Id="task",DestinationFilePath="model.gguf",ErrorMessage=(string)null
    }});
  }, path=>bool.Parse(frame()[2]), (_,_,_,_,_)=>{});
  int reloadCatalog=0;
  bool reconfigureRequired=frame()[0]=="Reconfigure";
  void Pause(int seconds) {
   if(seconds!=2)throw new Exception("Unexpected polling interval");
   pauses++;if(++frameIndex>=frames.Length)throw new Exception("Unexpected extra poll/restart");
   reloadCatalog=frame()[0]=="ReloadCatalog" ? 1 : 0;
   reconfigureRequired=frame()[0]=="Reconfigure";
  }
  Action main=()=>{
{{{block}}}
   initialized++;
  };
  main();return new[]{initialized,pauses,calls};
 }
}
public class FakeProgram {
 readonly Func<bool> running;public FakeProgram(Func<bool> f){running=f;}
 public bool IsRunning=>running();
}
""";
            var paths = ((string)AppContext.GetData("TRUSTED_PLATFORM_ASSEMBLIES")).Split(Path.PathSeparator)
                .Where(p => Path.GetDirectoryName(p) == Path.GetDirectoryName(typeof(object).Assembly.Location))
                .Append(typeof(JsonConvert).Assembly.Location).Distinct();
            var compilation = CSharpCompilation.Create("DownloadProbe" + Guid.NewGuid().ToString("N"),
                new[] { CSharpSyntaxTree.ParseText(code) }, paths.Select(p => MetadataReference.CreateFromFile(p)),
                new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary));
            using var stream = new MemoryStream();
            var result = compilation.Emit(stream);
            Assert.That(result.Success, Is.True, string.Join("\n", result.Diagnostics));
            var asm = Assembly.Load(stream.ToArray());
            probe = asm.GetType("DownloadProbe").GetMethod("Run");
            downloadType = asm.GetType("LailamaModelDownload");
        }

        [Test]
        public void MissingSelectionWaitsWithoutContactingDownloadManager()
        {
            Func<string,string,object> call = (_,_) => throw new InvalidOperationException();
            Func<string,bool> exists = _ => false;
            string state = "";
            Action<string,string,string,string,string> report = (s,_,_,_,_) => state = s;
            dynamic download = Activator.CreateInstance(downloadType, "", "repo/stale-00001-of-00002.gguf", null, call, exists, report);
            Assert.That((bool)download.Tick(), Is.False);
            Assert.That(state, Is.EqualTo("Pending"));
        }

        [Test]
        public void SharedSecondPartUsesTransferPathAndInstallsOnlyCompleteFile()
        {
            var dir = Directory.CreateTempSubdirectory();
            try {
                const string first = "model-00001-of-00002.gguf";
                var second = Path.Combine(dir.FullName, "model-00002-of-00002.gguf");
                File.WriteAllText(Path.Combine(dir.FullName, first), "weights");
                var stage = Path.Combine(dir.FullName, first + ".parts");
                var remote = Path.Combine(stage, "table.gguf");
                Directory.CreateDirectory(stage);
                File.WriteAllText(remote + ".part", "table");
                Func<string,string,object> call = (route,payload) => {
                    Assert.That(route, Does.EndWith("/GetStatus"));
                    Assert.That(payload, Is.EqualTo(remote));
                    return JsonConvert.SerializeObject(new { Success = true, Data = new { Status = "Downloading" } });
                };
                Func<string,bool> exists = File.Exists;
                Action<string,string,string,string,string> report = (_,_,_,_,_) => {};
                dynamic download = Activator.CreateInstance(downloadType, dir.FullName, first, "https://example.org/" + first,
                    call, exists, report, "https://example.org/ngram/table.gguf?download=true");
                Assert.That((bool)download.Tick(), Is.False);
                Assert.That(File.Exists(second), Is.False);
                File.Move(remote + ".part", remote);
                Assert.That((bool)download.Tick(), Is.True);
                Assert.That(File.ReadAllText(second), Is.EqualTo("table"));
            } finally { dir.Delete(true); }
        }

        [Test]
        public void SplitProfilesResolveBothDownloadUrls()
        {
            var root = new DirectoryInfo(TestContext.CurrentContext.TestDirectory);
            while (root != null && !File.Exists(Path.Combine(root.FullName, "HomeGenie.sln"))) root = root.Parent;
            var yaml = File.ReadAllText(Path.Combine(root.FullName, "assets/build/all/data/programs/940/models.yaml"));
            var models = new YamlDotNet.Serialization.DeserializerBuilder().Build()
                .Deserialize<System.Collections.Generic.Dictionary<string,System.Collections.Generic.Dictionary<string,string>>>(yaml);
            // Exercise a split URL even in releases with only single-file profiles.
            models.Add("fixture/model-00001-of-00002.gguf", new System.Collections.Generic.Dictionary<string,string> {
                ["Url"] = "https://example.org/resolve/main/q3/model-00001-of-00002.gguf?download=true"
            });
            models.Add("fixture/paired-00001-of-00002.gguf", new System.Collections.Generic.Dictionary<string,string> {
                ["Url"] = "https://example.org/resolve/main/paired-00001-of-00002.gguf",
                ["SecondPartUrl"] = "https://example.org/resolve/main/ngram/table.gguf?download=true"
            });
            var splits = models.Where(x => x.Key.EndsWith("-00001-of-00002.gguf", StringComparison.Ordinal)).ToArray();
            Assert.That(splits, Is.Not.Empty);
            foreach (var model in splits)
            {
                string requested = null, localName = null;
                Func<string,string,object> call = (route,payload) => {
                    if (route.EndsWith("/GetStatus")) return "{\"Success\":true,\"Data\":null}";
                    var task = Newtonsoft.Json.Linq.JObject.Parse(payload);
                    requested = (string)task["Url"];
                    localName = (string)task["Name"];
                    return "{\"Success\":true,\"Data\":{\"Id\":\"test\"}}";
                };
                Func<string,bool> exists = path => path == model.Key;
                Action<string,string,string,string,string> report = (_,_,_,_,_) => {};
                model.Value.TryGetValue("SecondPartUrl", out string secondUrl);
                dynamic download = Activator.CreateInstance(downloadType, "", model.Key, model.Value["Url"], call, exists, report, secondUrl);
                download.Start();
                Assert.That((bool)download.Tick(), Is.False);
                Assert.That(localName, Is.EqualTo(secondUrl == null ? model.Key.Replace("-00001-of-", "-00002-of-")
                    : Path.Combine(model.Key + ".parts", Path.GetFileName(new Uri(secondUrl).LocalPath))));
                Assert.That(requested, Is.EqualTo(secondUrl ?? model.Value["Url"].Replace("-00001-of-", "-00002-of-")));
            }
        }

        [Test]
        public void VisionUsesOnlyTheSelectedModelProfile()
        {
            const string model = "repo/model.gguf";
            const string url = "https://example.org/model.gguf";
            Func<string,string,object> call = (_,_) => throw new InvalidOperationException("Unexpected download");
            Action<string,string,string,string,string> report = (_,_,_,_,_) => {};
            foreach (var projector in new[] { null, "", "  ", "https://example.org/mmproj.gguf" })
            {
                string expected = string.IsNullOrWhiteSpace(projector) ? null : Path.Combine(model + ".vision", "mmproj.gguf");
                Func<string,bool> exists = path => path == model || path == expected;
                dynamic download = Activator.CreateInstance(downloadType, "", model, url, call, exists, report, null, projector);
                Assert.That((string)download.ProjectorFile, Is.EqualTo(expected));
                Assert.That((bool)download.Tick(), Is.True);
            }
        }

        [Test]
        public void VisionDownloadsOnlyTheMissingProjector()
        {
            const string model = "repo/model.gguf";
            const string projector = "https://example.org/mmproj.gguf?download=true";
            string requested = null;
            Func<string,string,object> call = (route,payload) => {
                if (route.EndsWith("/GetStatus")) return "{\"Success\":true,\"Data\":null}";
                var task = Newtonsoft.Json.Linq.JObject.Parse(payload);
                Assert.That((string)task["Name"], Is.EqualTo(Path.Combine(model+".vision","mmproj.gguf")));
                requested = (string)task["Url"];
                return "{\"Success\":true,\"Data\":{\"Id\":\"vision\"}}";
            };
            Func<string,bool> exists = path => path == model;
            Action<string,string,string,string,string> report = (_,_,_,_,_) => {};
            dynamic download = Activator.CreateInstance(downloadType, "", model, "https://example.org/model.gguf",
                call, exists, report, null, projector);
            download.Start();
            Assert.That((bool)download.Tick(), Is.False);
            Assert.That(requested, Is.EqualTo(projector));
        }

        [TestCase("complete")]
        [TestCase("cancel")]
        [TestCase("existing")]
        [TestCase("retry")]
        [TestCase("lost")]
        [TestCase("paused-boundary")]
        public void SplitModelDownloadsOnePartAtATime(string scenario)
        {
            const string first = "repo/model-00001-of-00002.gguf";
            const string second = "repo/model-00002-of-00002.gguf";
            const string url = "https://example.org/files/model-00001-of-00002.gguf?download=true";
            var files = new System.Collections.Generic.HashSet<string>();
            var tasks = new System.Collections.Generic.Dictionary<string, string>();
            var commands = new System.Collections.Generic.List<string>();
            var requests = new System.Collections.Generic.List<string>();
            string progress = "", state = "";
            if (scenario == "existing") files.Add(first);
            object Call(string route, string payload)
            {
                string cmd = route.Split('/').Last();
                if (cmd == "GetStatus")
                    return JsonConvert.SerializeObject(new { Success = true,
                        Data = tasks.TryGetValue(payload, out var status)
                            ? new { Status = status, Id = payload, ProgressPercentage = 50 } : null });
                var data = Newtonsoft.Json.Linq.JObject.Parse(payload);
                if (cmd == "Enqueue")
                {
                    string name = (string)data["Name"];
                    tasks.Add(name, "Downloading");
                    requests.Add((string)data["Url"]);
                    return JsonConvert.SerializeObject(new { Success = true, Data = new { Id = name } });
                }
                string id = (string)data["Id"];
                commands.Add(cmd + ":" + id);
                if (cmd == "Delete") tasks.Remove(id);
                else if (tasks[id] != "Completed") tasks[id] = cmd == "Pause" ? "Paused" : "Downloading";
                return null;
            }
            Action<string,string,string,string,string> report = (s,_,_,_,p) => { state = s; progress = p; };
            dynamic download = Activator.CreateInstance(downloadType, "", first, url,
                (Func<string,string,object>)Call, (Func<string,bool>)files.Contains, report);
            Assert.That((bool)download.Tick(), Is.False);
            Assert.That(requests, Is.Empty);
            download.Start();
            Assert.That((bool)download.Tick(), Is.False);
            if (scenario != "existing")
            {
                Assert.That(requests, Is.EqualTo(new[] { url }));
                download.Tick();
                Assert.That(progress, Is.EqualTo("25.00"));
                tasks[first] = "Completed";
                Assert.That((bool)download.Tick(), Is.False);
                Assert.That(requests.Count, Is.EqualTo(1));
                files.Add(first);
                if (scenario == "paused-boundary")
                {
                    download.Control("Pause");
                    download.Tick();
                    Assert.That(requests.Count, Is.EqualTo(1));
                    download.Control("Resume");
                    commands.Clear();
                }
                Assert.That((bool)download.Tick(), Is.False);
            }
            Assert.That(requests.Last(), Is.EqualTo(url.Replace("00001", "00002")));
            download.Tick();
            Assert.That(progress, Is.EqualTo("75.00"));
            download.Control("Pause");
            download.Tick();
            Assert.That(state, Is.EqualTo("Paused"));
            download.Control("Resume");
            Assert.That(commands, Is.EqualTo(new[] { "Pause:" + second, "Resume:" + second }));
            if (scenario == "cancel")
            {
                download.Control("Delete");
                Assert.That((bool)download.Tick(), Is.False);
                Assert.That(tasks, Is.Empty);
                return;
            }
            if (scenario == "retry")
            {
                tasks[second] = "Error";
                download.Tick();
                Assert.That(state, Is.EqualTo("Error"));
                download.Start();
                Assert.That(tasks[second], Is.EqualTo("Downloading"));
            }
            tasks[second] = "Completed";
            Assert.That((bool)download.Tick(), Is.False);
            files.Add(second);
            if (scenario == "lost")
            {
                files.Remove(first);
                Assert.That((bool)download.Tick(), Is.False);
                Assert.That(state, Is.Not.EqualTo("Complete"));
                return;
            }
            Assert.That((bool)download.Tick(), Is.True);
            Assert.That(state, Is.EqualTo("Complete"));
            Assert.That(requests.Count, Is.EqualTo(scenario == "existing" ? 1 : 2));
        }



        [TestCase("Downloading:100:false,Completed:100:false,Completed:100:true", 1, 2, 3)]
        [TestCase("Downloading:100:false,Downloading:100:true,Completed:100:true", 1, 2, 3)]
        [TestCase("Paused:100:false,Error:100:false,Completed:100:true", 1, 2, 3)]
        [TestCase("Missing:0:false,Completed:100:true", 1, 1, 2)]
        [TestCase("Downloading:40:false,Stopped:40:false", 0, 1, 1)]
        [TestCase("Downloading:40:false,Reconfigure:40:false", 0, 1, 1)]
        [TestCase("Downloading:40:false,ReloadCatalog:40:false", 0, 1, 1)]
        [TestCase("Unavailable:0:false,Completed:100:true", 1, 1, 2)]
        [TestCase("Unavailable:0:false,Unavailable:0:false,Completed:100:true", 1, 2, 3)]
        [TestCase("Empty:0:false,Completed:100:true", 1, 1, 2)]
        [TestCase("Malformed:0:false,Completed:100:true", 1, 1, 2)]
        [TestCase("Scalar:0:false,Completed:100:true", 1, 1, 2)]
        [TestCase("Unavailable:0:false,Stopped:0:false", 0, 1, 1)]
        [TestCase("Unavailable:0:false,Reconfigure:0:false", 0, 1, 1)]
        [TestCase("Completed:100:true", 1, 0, 0)]
        public void WaitsForFinalizedModelWithoutRestart(string scenario, int initializations, int pauses, int polls)
        {
            Assert.That((int[])probe.Invoke(null, new object[] { scenario }),
                Is.EqualTo(new[] { initializations, pauses, polls }));
        }
    }
}
