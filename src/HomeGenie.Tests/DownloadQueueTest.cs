using System;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Reflection;
using System.Threading;
using System.Threading.Tasks;
using System.Xml.Linq;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Newtonsoft.Json;
using NUnit.Framework;

namespace HomeGenie.Tests;

[TestFixture]
public class DownloadQueueTest
{
    private Type manager;
    private string root;
    private const string Url = "https://example.invalid/test.gguf";

    [OneTimeSetUp]
    public void CompileShippedProgram()
    {
        var dir = new DirectoryInfo(TestContext.CurrentContext.TestDirectory);
        const string path = "assets/build/all/data/packages/homegenie/homegenie-base/programs.xml";
        while (dir != null && !File.Exists(Path.Combine(dir.FullName, path))) dir = dir.Parent;
        var program = XDocument.Load(Path.Combine(dir.FullName, path)).Root.Elements("ProgramBlock")
            .Single(p => p.Element("Address")?.Value == "575");
        var context = program.Element("ScriptContext").Value.Split('\n');
        var code = "using System;\nusing System.Linq;\nusing Newtonsoft.Json;\n" +
            string.Join("\n", context.Select(l => l.StartsWith("#using ") ? l.Substring(1) + ";" : l));
        var refs = ((string)AppContext.GetData("TRUSTED_PLATFORM_ASSEMBLIES")).Split(Path.PathSeparator)
            .Append(typeof(JsonConvert).Assembly.Location).Distinct().Select(p => MetadataReference.CreateFromFile(p));
        using var buffer = new MemoryStream();
        var result = CSharpCompilation.Create("QueueTest", new[] { CSharpSyntaxTree.ParseText(code) }, refs,
            new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary)).Emit(buffer);
        Assert.That(result.Success, Is.True, string.Join("\n", result.Diagnostics));
        manager = Assembly.Load(buffer.ToArray()).GetType("DownloadManager");
    }

    [SetUp] public void Setup() => root = Directory.CreateTempSubdirectory().FullName;
    [TearDown] public void Cleanup() => Directory.Delete(root, true);

    private sealed class Server(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> send) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage req, CancellationToken ct) => send(req, ct);
    }

    private dynamic Open(Server server) =>
        Activator.CreateInstance(manager, root, (Action<string>)Console.WriteLine, server);

    [TestCase(206, 3, "abcdef")]
    [TestCase(200, 0, "def")]
    [TestCase(206, 2, null)]
    public async Task RestartUsesDiskLengthAndChecksRange(int status, int from, string expected)
    {
        var id = Guid.NewGuid();
        var file = Path.Combine(root, "test.gguf");
        File.WriteAllText(file + ".part", "abc");
        File.WriteAllText(Path.Combine(root,"queue.json"), JsonConvert.SerializeObject(new[] {
            new { Id=id, Url, DestinationFolder=root, FileName="test.gguf", Status="Downloading",
                Validator="\"original\"", TotalBytes=6, OriginatorPayloadJson="{}" }
        }));
        long? offset = null;
        string validator = null;
        using var queue = Open(new Server((req, ct) => {
            offset = req.Headers.Range?.Ranges.Single().From;
            validator = req.Headers.IfRange?.ToString();
            var response = new HttpResponseMessage((HttpStatusCode)status) { Content = new StringContent("def") };
            if (status == 206) response.Content.Headers.ContentRange = new ContentRangeHeaderValue(from, 5, 6);
            return Task.FromResult(response);
        }));
        dynamic task = queue.GetTasks()[0];
        await ((Task)task.DownloadOperation).WaitAsync(TimeSpan.FromSeconds(5));
        Assert.That((Guid)task.Id, Is.EqualTo(id));
        Assert.That(offset, Is.EqualTo(3));
        Assert.That(validator, Is.EqualTo("\"original\""));
        if (expected == null)
        {
            Assert.That((string)task.Status.ToString(), Is.EqualTo("Error"));
            Assert.That(File.ReadAllText(file+".part"), Is.EqualTo("abc"));
            Assert.That(File.Exists(file), Is.False);
            return;
        }
        Assert.That(File.ReadAllText(file), Is.EqualTo(expected));
        Assert.That((bool)queue.DeleteDownload(id,true), Is.False);
        Assert.That(File.ReadAllText(Path.Combine(root,"queue.json")), Is.EqualTo("[]"));
    }

    [Test]
    public async Task OnlyActiveTransfersResumeAfterShutdown()
    {
        var entered = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        Guid paused;
        using (var queue = Open(new Server(async (_, ct) => {
            entered.TrySetResult(true);
            await Task.Delay(Timeout.Infinite, ct);
            throw new InvalidOperationException();
        })))
        {
            dynamic t = queue.EnqueueDownload(Url, root, "{}");
            paused = t.Id;
            await entered.Task.WaitAsync(TimeSpan.FromSeconds(5));
            Assert.That((Guid)queue.EnqueueDownload(Url,root,"{}").Id, Is.EqualTo(paused));
            Assert.That((bool)queue.PauseDownload(paused), Is.True);
            queue.EnqueueDownload(Url+"2",root,"{}");
        }
        int count = 0;
        using var restored = Open(new Server((_, ct) => {
            Interlocked.Increment(ref count);
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("done") });
        }));
        foreach (dynamic item in restored.GetTasks())
            if ((Guid)item.Id != paused) await ((Task)item.DownloadOperation).WaitAsync(TimeSpan.FromSeconds(5));
        Assert.That(count, Is.EqualTo(1));
        Assert.That((bool)restored.ResumeDownload(paused), Is.True);
        foreach (dynamic item in restored.GetTasks()) await ((Task)item.DownloadOperation).WaitAsync(TimeSpan.FromSeconds(5));
        Assert.That(count, Is.EqualTo(2));
    }

    [Test]
    public async Task FailureSurvivesRestartUntilExplicitRetry()
    {
        Guid id;
        using (var queue = Open(new Server((_, _) =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.ServiceUnavailable)))))
        {
            dynamic item = queue.EnqueueDownload(Url,root,"{}");
            id = item.Id;
            await ((Task)item.DownloadOperation).WaitAsync(TimeSpan.FromSeconds(5));
        }
        using var restored = Open(new Server((_, _) =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("ok") })));
        dynamic t = restored.GetTasks()[0];
        Assert.That((string)t.Status.ToString(), Is.EqualTo("Error"));
        Assert.That((Task)t.DownloadOperation, Is.Null);
        Assert.That((bool)restored.ResumeDownload(id), Is.True);
        await ((Task)t.DownloadOperation).WaitAsync(TimeSpan.FromSeconds(5));
        Assert.That(File.ReadAllText(Path.Combine(root,"test.gguf")), Is.EqualTo("ok"));
    }

    [Test]
    public void DiscardOnlyRemovesPartialAndDoesNotRestoreIt()
    {
        var id = Guid.NewGuid();
        var file = Path.Combine(root, "test.gguf");
        File.WriteAllText(file,"previous");
        File.WriteAllText(file+".part","abc");
        File.WriteAllText(Path.Combine(root,"queue.json"), JsonConvert.SerializeObject(new[] {
            new { Id=id, Url, DestinationFolder=root, FileName="test.gguf", Status="Paused", TotalBytes=6 }
        }));
        using (var queue = Open(new Server((_, _) => throw new InvalidOperationException())))
        {
            Assert.That((bool)queue.DeleteDownload(id,true), Is.True);
            Assert.That(File.Exists(file+".part"), Is.False);
            Assert.That(File.ReadAllText(file), Is.EqualTo("previous"));
        }
        using var restored = Open(new Server((_, _) => throw new InvalidOperationException()));
        Assert.That((int)restored.GetTasks().Count, Is.Zero);
    }
}
