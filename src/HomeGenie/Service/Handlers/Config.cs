/*
   Copyright 2012-2025 G-Labs (https://github.com/genielabs)

   This program is free software: you can redistribute it and/or modify
   it under the terms of the GNU Affero General Public License as
   published by the Free Software Foundation, either version 3 of the
   License, or (at your option) any later version.

   This program is distributed in the hope that it will be useful,
   but WITHOUT ANY WARRANTY; without even the implied warranty of
   MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
   GNU Affero General Public License for more details.

   You should have received a copy of the GNU Affero General Public License
   along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

/*
 *     Author: Generoso Martello <gene@homegenie.it>
 *     Project Homepage: https://homegenie.it
 */

using HomeGenie.Automation;
using HomeGenie.Data;
using HomeGenie.Service.Constants;
using HomeGenie.Service.Logging;
using MIG;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Xml.Serialization;
using Esprima;
using HomeGenie.Automation.Scripting;
using HomeGenie.Data.UI;
using Innovative.SolarCalculator;
using System.IO.Ports;

using MIG.Gateways;
using MIG.Gateways.Authentication;
using MIG.Interfaces.HomeAutomation.Commons;

namespace HomeGenie.Service.Handlers
{
    public class Config
    {
        private readonly HomeGenieService homegenie;
        private readonly string widgetBasePath;
        private readonly string tempFolderPath;
        private readonly string groupWallpapersPath;

        public Config(HomeGenieService hg)
        {
            homegenie = hg;
            tempFolderPath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, Utility.GetTmpFolder());
            widgetBasePath = Path.Combine(Utility.GetDataFolder(), "widgets");
            groupWallpapersPath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "html", "images", "wallpapers");
        }

        public void ProcessRequest(MigClientRequest request)
        {
            var migCommand = request.Command;

            // Legacy installation endpoints are unavailable until YoT supports them.
            // Internal installation/restore functions remain available.
            if (migCommand.Command == "Interface.Import" ||
                migCommand.Command == "Interface.Install")
            {
                request.ResponseData = new ResponseStatus(Status.Error,
                    "Legacy interface installation endpoints are disabled until supported by YoT.");
                return;
            }


            string remoteEndpoint = "local";
            if (request.Context != null && request.Context.Data is HttpListenerContext)
            {
                remoteEndpoint = (request.Context.Data as HttpListenerContext).Request.RemoteEndPoint.ToString();
            }

            string response = "";
            switch (migCommand.Command)
            {
            case "WebSocket.GetToken":
                string token = "";
                var webSocketGateway = (WebSocketGateway)homegenie.MigService.GetGateway(Gateways.WebSocketGateway);
                if (webSocketGateway != null)
                {
                    // authorization token will be valid for 10 seconds
                    token = webSocketGateway.GetAuthorizationToken(10).Value;
                }
                request.ResponseData = new ResponseText(token);
                break;

            case "Interfaces.List":
                response = "[ ";
                foreach (var migInterface in homegenie.Interfaces)
                {
                    var ifaceConfig = homegenie.SystemConfiguration.MigService.GetInterface(migInterface.GetDomain());
                    if (ifaceConfig == null || !ifaceConfig.IsEnabled)
                    {
                        continue;
                    }
                    response += "{ \"Domain\" : \"" + migInterface.GetDomain() + "\", \"IsConnected\" : \"" + migInterface.IsConnected + "\" },";
                }
                if (homegenie.UpdateChecker != null && homegenie.UpdateChecker.IsUpdateAvailable)
                {
                    response += "{ \"Domain\" : \"" + Domains.HomeGenie_UpdateChecker + "\", \"IsConnected\" : \"True\" }";
                    response += " ]";
                }
                else
                {
                    response = response.Substring(0, response.Length - 1) + " ]";
                }
                request.ResponseData = response;
                break;

            case "Interfaces.ListConfig":
                response = "[ ";
                foreach (var migInterface in homegenie.Interfaces)
                {
                    var ifaceConfig = homegenie.SystemConfiguration.MigService.GetInterface(migInterface.GetDomain());
                    if (ifaceConfig == null)
                        continue;
                    response += JsonConvert.SerializeObject(ifaceConfig) + ",";
                }
                response = response.Substring(0, response.Length - 1) + " ]";
                request.ResponseData = response;
                break;

            //TODO: should this be moved somewhere to MIG?
            case "Interfaces.Configure":
                switch (migCommand.GetOption(0))
                {
                case "Hardware.SerialPorts":
                    if (Environment.OSVersion.Platform == PlatformID.Unix)
                    {
                        var serialPorts = SerialPort.GetPortNames();
                        var portList = new List<string>();
                        for (int p = serialPorts.Length - 1; p >= 0; p--)
                        {
                            portList.Add(serialPorts[p]);
                        }
                        request.ResponseData = portList;
                    }
                    else
                    {
                        var portNames = SerialPort.GetPortNames();
                        request.ResponseData = portNames;
                    }
                    break;

                }
                break;

            case "Interface.Import":
                string downloadUrl = migCommand.GetOption(0);
                response = "";
                string ifaceFileName = Path.Combine(tempFolderPath, "mig_interface_import.zip");
                string outputFolder = Path.Combine(tempFolderPath, "mig");
                Utility.FolderCleanUp(outputFolder);

                try
                {
                    if (String.IsNullOrWhiteSpace(downloadUrl))
                    {
                        // file uploaded by user
                        WebServiceUtility.SaveFile(request.RequestData, ifaceFileName);
                    }
                    else
                    {
                        // download file from url
                        using (var client = new WebClient())
                        {
                            client.DownloadFile(downloadUrl, ifaceFileName);
                            client.Dispose();
                        }
                    }
                }
                catch
                {
                    // TODO: report exception
                }

                try
                {
                    if (!Directory.Exists(outputFolder))
                    {
                        Directory.CreateDirectory(outputFolder);
                    }
                    Utility.UncompressZip(ifaceFileName, outputFolder);
                    File.Delete(ifaceFileName);

                    var migInt = homegenie.PackageManager.GetInterfaceConfig(Path.Combine(outputFolder, "configuration.xml"));
                    if (migInt != null)
                    {
                        response = String.Format("{0} ({1})\n{2}\n", migInt.Domain, migInt.AssemblyName, migInt.Description);
                        // Check for README notes and append them to the response
                        var readmeFile = Path.Combine(outputFolder, "README.TXT");
                        if (File.Exists(readmeFile))
                        {
                            response += File.ReadAllText(readmeFile);
                        }
                        request.ResponseData = new ResponseText(response);
                    }
                    else
                    {
                        request.ResponseData = new ResponseText("NOT A VALID ADD-ON PACKAGE");
                    }
                }
                catch
                {
                    // TODO: report exception
                }
                break;

            case "Interface.Install":
                // install the interface package from the unpacked archive folder
                if (homegenie.PackageManager.InterfaceInstall(Path.Combine(tempFolderPath, "mig")))
                    request.ResponseData = new ResponseText("OK");
                else
                    request.ResponseData = new ResponseText("NOT A VALID ADD-ON PACKAGE");
                break;

            case "System.GetVersion":
                request.ResponseData = homegenie.UpdateChecker.GetCurrentRelease();
                break;

            case "System.GetBootProgress":
                request.ResponseData = homegenie.BootProgress;
                break;

            case "System.Configure":
                if (migCommand.GetOption(0) == "Location.Set")
                {
                    bool success = false;
                    try
                    {
                        homegenie.SystemConfiguration.HomeGenie.Location = request.RequestText;
                        homegenie.SaveData();
                        success = true;
                    } catch { }
                    request.ResponseData = new ResponseStatus(success ? Status.Ok : Status.Error);
                }
                if (migCommand.GetOption(0) == "Location.Get")
                {
                    var location = homegenie.ProgramManager.SchedulerService.Location;
                    var sun = new SolarTimes(DateTime.UtcNow.ToLocalTime(), location["latitude"].Value, location["longitude"].Value);
                    var sunData = JsonConvert.SerializeObject(sun, Formatting.Indented,
                        new JsonSerializerSettings { NullValueHandling = NullValueHandling.Ignore, Error = (sender, errorArgs)=>
                        {
                            var currentError = errorArgs.ErrorContext.Error.Message;
                            errorArgs.ErrorContext.Handled = true;
                        } });
                    request.ResponseData = JsonConvert.DeserializeObject(homegenie.SystemConfiguration.HomeGenie.Location);
                    (request.ResponseData as dynamic).sunData = JsonConvert.DeserializeObject(sunData);
                }
                else if (migCommand.GetOption(0) == "Location.Search")
                {
                    request.ResponseData = CityCatalog.Search(migCommand.GetOption(1)).Select(city => new
                    {
                        description = city.Description,
                        weatherQuery = city.WeatherQuery,
                        timeZoneId = city.TimeZoneId,
                        latitude = city.Latitude,
                        longitude = city.Longitude
                    }).ToArray();
                }
                else if (migCommand.GetOption(0) == "Location.Lookup")
                {
                    var coordinates = migCommand.GetOption(1)?.Split(',');
                    if (coordinates?.Length != 2 ||
                        !double.TryParse(coordinates[0], NumberStyles.Float, CultureInfo.InvariantCulture, out double latitude) ||
                        !double.TryParse(coordinates[1], NumberStyles.Float, CultureInfo.InvariantCulture, out double longitude) ||
                        !(latitude is >= -90 and <= 90 && longitude is >= -180 and <= 180))
                    {
                        request.ResponseData = new { status = "INVALID_REQUEST", plus_code = new { } };
                        return;
                    }

                    var city = CityCatalog.FindNearby(latitude, longitude);
                    request.ResponseData = new
                    {
                        status = city == null ? "ZERO_RESULTS" : "OK",
                        name = city?.Description,
                        // Older YoT clients expect this object even when no Plus Code is available.
                        plus_code = new { }
                    };
                }
                else if (migCommand.GetOption(0) == "Location.GeoCode")
                {
                    request.ResponseData = CityCatalog.Geocode(migCommand.GetOption(1)).Select(city => new
                    {
                        formatted_address = city.Description,
                        geometry = new { location = new { lat = city.Latitude, lng = city.Longitude } }
                    }).ToArray();
                }
                else if (migCommand.GetOption(0) == "Service.Restart")
                {
                    RestartService();
                    request.ResponseData = new ResponseStatus(Status.Ok, "RESTART");
                }
                else if (migCommand.GetOption(0) == "UpdateManager.UpdatesList")
                {
                    if (homegenie.UpdateChecker.RemoteUpdates != null)
                        request.ResponseData = homegenie.UpdateChecker.RemoteUpdates;
                    else
                        request.ResponseData = new ResponseStatus(Status.Error);
                }
                else if (migCommand.GetOption(0) == "UpdateManager.Check")
                {
                    bool checkSuccess = homegenie.UpdateChecker.Check();
                    request.ResponseData = new ResponseStatus(checkSuccess ? Status.Ok : Status.Error);
                }
                else if (migCommand.GetOption(0) == "UpdateManager.ManualUpdate")
                {
                    try {
                    using var manualUpdate = homegenie.UpdateChecker.BeginManualUpdate();
                    homegenie.RaiseEvent(
                        Domains.HomeGenie_System,
                        Domains.HomeGenie_UpdateChecker,
                        SourceModule.Master,
                        "HomeGenie Manual Update",
                        Properties.InstallProgressMessage,
                        "Receiving update file"
                    );
                    var responseStatus = Status.Ok;
                    string responseMessage = "";
                    // file uploaded by user
                    Utility.FolderCleanUp(tempFolderPath);
                    string archiveName = Path.Combine(tempFolderPath, "homegenie_update_file.tgz");
                    try
                    {
                        WebServiceUtility.SaveFile(request.RequestData, archiveName);
                        var files = Utility.UncompressTgz(archiveName, tempFolderPath);
                        File.Delete(archiveName);
                        string relInfo = Path.Combine(tempFolderPath, "homegenie", "release_info.xml");
                        if (File.Exists(relInfo))
                        {
                            var updateRelease = UpdateChecker.GetReleaseFile(relInfo);
                            var currentRelease = homegenie.UpdateChecker.GetCurrentRelease();
                            if (currentRelease == null || updateRelease.ReleaseDate >= currentRelease.ReleaseDate)
                            {
                                string installPath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "_update", "files");
                                Utility.FolderCleanUp(installPath);
                                Directory.Move(Path.Combine(tempFolderPath, "homegenie"), Path.Combine(installPath, "homegenie"));
                                var installStatus = homegenie.UpdateChecker.InstallFiles();
                                if (installStatus == UpdateChecker.InstallStatus.Error)
                                {
                                    responseStatus = Status.Error;
                                }
                                else
                                {
                                    if (installStatus == UpdateChecker.InstallStatus.RestartRequired)
                                    {
                                        responseMessage = "RESTART";
                                        RestartService();
                                    }
                                    else
                                    {
                                        homegenie.RaiseEvent(Domains.HomeGenie_System, Domains.HomeGenie_System, SourceModule.Master, "HomeGenie System", Properties.HomeGenieStatus, "UPDATED");
                                    }
                                }
                            }
                            else
                            {
                                responseStatus = Status.Error;
                                responseMessage = "Installed release is newer than update file";
                                homegenie.RaiseEvent(
                                    Domains.HomeGenie_System,
                                    Domains.HomeGenie_UpdateChecker,
                                    SourceModule.Master,
                                    "HomeGenie Manual Update",
                                    Properties.InstallProgressMessage,
                                    "ERROR: " + responseMessage
                                );
                            }
                        }
                        else
                        {
                            responseStatus = Status.Error;
                            responseMessage = "Invalid update file";
                            homegenie.RaiseEvent(
                                Domains.HomeGenie_System,
                                Domains.HomeGenie_UpdateChecker,
                                SourceModule.Master,
                                "HomeGenie Manual Update",
                                Properties.InstallProgressMessage,
                                "ERROR: " + responseMessage
                            );
                        }
                    }
                    catch (Exception e)
                    {
                        responseStatus = Status.Error;
                        responseMessage = "Exception occurred (" + e.Message + ")";
                        homegenie.RaiseEvent(
                            Domains.HomeGenie_System,
                            Domains.HomeGenie_UpdateChecker,
                            SourceModule.Master,
                            "HomeGenie Update Checker",
                            Properties.InstallProgressMessage,
                            "ERROR: " + responseMessage
                        );
                    }
                    request.ResponseData = new ResponseStatus(responseStatus, responseMessage);
                    } catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                }
                else if (migCommand.GetOption(0) == "UpdateManager.DownloadStatus")
                {
                    try { request.ResponseData = homegenie.UpdateChecker.DownloadStatus(); }
                    catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                }
                else if (migCommand.GetOption(0) == "UpdateManager.PauseDownload")
                {
                    try { request.ResponseData = homegenie.UpdateChecker.PauseDownload(); }
                    catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                }
                else if (migCommand.GetOption(0) == "UpdateManager.DownloadUpdate")
                {
                    try { request.ResponseData = homegenie.UpdateChecker.DownloadUpdateFiles(!string.IsNullOrWhiteSpace(request.RequestText) && (bool?)JObject.Parse(request.RequestText)["restart"] == true); }
                    catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                }
                else if (migCommand.GetOption(0) == "UpdateManager.InstallUpdate")
                {
                    var responseStatus = Status.Ok;
                    string responseMessage = "";
                    try {
                    homegenie.SaveData();
                    var installStatus = homegenie.UpdateChecker.InstallDownloadedUpdate();
                    if (installStatus == UpdateChecker.InstallStatus.Error)
                    {
                        responseStatus = Status.Error;
                    }
                    else
                    {
                        if (installStatus == UpdateChecker.InstallStatus.RestartRequired)
                        {
                            responseMessage = "RESTART";
                            RestartService();
                        }
                        else
                        {
                            homegenie.LoadConfiguration();
                            homegenie.UpdateChecker.Check();
                        }
                    }
                    request.ResponseData = new ResponseStatus(responseStatus, responseMessage);
                    } catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                }
                else if (migCommand.GetOption(0) == "SystemLogging.DownloadCsv")
                {
                    string csvlog = "";
                    string logpath = FileLogProcessor.GetLogPath();
                    if (migCommand.GetOption(1) == "1")
                    {
                        logpath += ".bak";
                    }
                    if (!string.IsNullOrEmpty(logpath) && File.Exists(logpath))
                    {
                        using (var fs = new FileStream(logpath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
                        using (var sr = new StreamReader(fs, Encoding.Default))
                        {
                            csvlog = sr.ReadToEnd();
                        }
                    }
                    (request.Context.Data as HttpListenerContext).Response.AddHeader(
                        "Content-Type", "application/octet-stream; charset=utf-8"
                    );
                    (request.Context.Data as HttpListenerContext).Response.AddHeader("Content-Disposition", "attachment;filename=homegenie_log_" + migCommand.GetOption(1) + ".csv");
                    request.ResponseData = csvlog;
                }
                else if (migCommand.GetOption(0) == "SystemLogging.Enable")
                {
                    FileLogProcessor.SetEnabled(true);
                    homegenie.SystemConfiguration.HomeGenie.EnableLogFile = "true";
                    homegenie.SystemConfiguration.Update();
                    request.ResponseData = new ResponseStatus(Status.Ok);
                }
                else if (migCommand.GetOption(0) == "SystemLogging.Disable")
                {
                    FileLogProcessor.SetEnabled(false);
                    homegenie.SystemConfiguration.HomeGenie.EnableLogFile = "false";
                    homegenie.SystemConfiguration.Update();
                    request.ResponseData = new ResponseStatus(Status.Ok);
                }
                else if (migCommand.GetOption(0) == "SystemLogging.IsEnabled")
                {
                    request.ResponseData = new ResponseText((homegenie.SystemConfiguration.HomeGenie.EnableLogFile.ToLower().Equals("true") ? "1" : "0"));
                }
                else if (migCommand.GetOption(0) == "Security.SetPassword")
                {
                    // password only for now, with fixed user login 'admin'
                    string defaultUser = homegenie.SystemConfiguration.HomeGenie.Username;
                    // WebServiceGateway requires password to be encrypted using the `Digest.CreatePassword(..)` method.
                    // This applies both to 'Digest' and 'Basic' authentication methods.
                    string password = migCommand.GetOption(1) == "" ? "" : Digest.CreatePassword(defaultUser, HomeGenieService.authenticationRealm, migCommand.GetOption(1));
                    homegenie.MigService.GetGateway(Gateways.WebServiceGateway)
                        .SetOption(WebServiceGatewayOptions.Authentication,
                            String.IsNullOrEmpty(password) ? WebAuthenticationSchema.None : WebAuthenticationSchema.Digest);
                    homegenie.SystemConfiguration.HomeGenie.Password = password;
                    homegenie.SaveData();
                    request.ResponseData = new ResponseStatus(Status.Ok);
                }
                else if (migCommand.GetOption(0) == "Security.ClearPassword")
                {
                    homegenie.MigService.GetGateway(Gateways.WebServiceGateway)
                        .SetOption(WebServiceGatewayOptions.Authentication, WebAuthenticationSchema.None);
                    homegenie.SystemConfiguration.HomeGenie.Password = "";
                    homegenie.SaveData();
                    request.ResponseData = new ResponseStatus(Status.Ok);
                }
                else if (migCommand.GetOption(0) == "Security.HasPassword")
                {
                    var password = homegenie.SystemConfiguration.HomeGenie.Password;
                    request.ResponseData = new ResponseText(String.IsNullOrEmpty(password) ? "0" : "1");
                }
                // TODO: deprecate 'HttpService.Get/SetWebCacheEnabled'
                else if (migCommand.GetOption(0) == "HttpService.SetWebCacheEnabled")
                {
                    if (migCommand.GetOption(1) == "1")
                    {
                        homegenie.MigService.GetGateway(Gateways.WebServiceGateway)
                            .SetOption(WebServiceGatewayOptions.EnableFileCaching, "true");
                    }
                    else
                    {
                        homegenie.MigService.GetGateway(Gateways.WebServiceGateway)
                            .SetOption(WebServiceGatewayOptions.EnableFileCaching, "false");
                    }
                    homegenie.SystemConfiguration.Update();
                    request.ResponseData = new ResponseStatus(Status.Ok);
                }
                else if (migCommand.GetOption(0) == "HttpService.GetWebCacheEnabled")
                {
                    // TODO: deprecate this "Web Caching" mode both in HG and MIG
                    var fileCaching = homegenie.MigService.GetGateway(Gateways.WebServiceGateway)
                        .GetOption(WebServiceGatewayOptions.EnableFileCaching);
                    request.ResponseData = new ResponseText(fileCaching != null ? fileCaching.Value : "false");
                }
                else if (migCommand.GetOption(0) == "HttpService.GetPort")
                {
                    var port = homegenie.MigService.GetGateway(Gateways.WebServiceGateway)
                        .GetOption(WebServiceGatewayOptions.Port);
                    request.ResponseData = new ResponseText(port != null ? port.Value : "8080");
                }
                else if (migCommand.GetOption(0) == "HttpService.SetPort")
                {
                    homegenie.MigService.GetGateway(Gateways.WebServiceGateway)
                        .SetOption(WebServiceGatewayOptions.Port, migCommand.GetOption(1));
                    homegenie.SystemConfiguration.Update();
                    request.ResponseData = new ResponseStatus(Status.Ok);
                }
                else if (migCommand.GetOption(0) == "HttpService.GetHostHeader")
                {
                    var host = homegenie.MigService.GetGateway(Gateways.WebServiceGateway)
                        .GetOption(WebServiceGatewayOptions.Host);
                    request.ResponseData = new ResponseText(host != null ? host.Value : "*");
                }
                else if (migCommand.GetOption(0) == "HttpService.SetHostHeader")
                {
                    homegenie.MigService.GetGateway(Gateways.WebServiceGateway)
                        .SetOption(WebServiceGatewayOptions.Host, migCommand.GetOption(1));
                    homegenie.SystemConfiguration.Update();
                    request.ResponseData = new ResponseStatus(Status.Ok);
                }
                else if (migCommand.GetOption(0) == "System.ConfigurationRestore")
                {
                    // file uploaded by user
                    Utility.FolderCleanUp(tempFolderPath);
                    string archivename = Path.Combine(tempFolderPath, "homegenie_restore_config.zip");
                    try
                    {
                        WebServiceUtility.SaveFile(request.RequestData, archivename);
                        Utility.UncompressZip(archivename, tempFolderPath);
                        File.Delete(archivename);
                        // check if it's a valid system backup file
                        var serializer = new XmlSerializer(typeof(SystemConfiguration));
                        var reader = new StreamReader(Path.Combine(tempFolderPath, "systemconfig.xml"));
                        var systemConfig = (SystemConfiguration)serializer.Deserialize(reader);
                        reader.Close();
                        request.ResponseData = new ResponseStatus(Status.Ok, JsonConvert.SerializeObject(new
                        {
                            SystemName = systemConfig.HomeGenie.SystemName,
                            RequirePassword = systemConfig.HomeGenie.Password.Length > 0,
                            ServicePort = systemConfig.MigService.GetGateway("WebServiceGateway").Options.Find(o => o.Name == "Port").Value,
                            ServiceHost = systemConfig.MigService.GetGateway("WebServiceGateway").Options.Find(o => o.Name == "Host").Value,
                            Interfaces = systemConfig.MigService.Interfaces.FindAll(i => i.IsEnabled).ConvertAll(i => new
                            {
                                Domain = i.Domain,
                                Description = i.Description
                            })
                        }));
                    }
                    catch
                    {
                        Utility.FolderCleanUp(tempFolderPath);
                        request.ResponseData = new ResponseStatus(Status.Error);
                    }
                }
                else if (migCommand.GetOption(0) == "System.ConfigurationRestoreS1")
                {
                    var serializer = new XmlSerializer(typeof(List<ProgramBlock>));
                    var reader = new StreamReader(Path.Combine(tempFolderPath, "programs.xml"));
                    var newProgramsData = (List<ProgramBlock>)serializer.Deserialize(reader);
                    reader.Close();
                    var newProgramList = new List<ProgramBlock>();
                    foreach (ProgramBlock program in newProgramsData)
                    {
                        if (program.Address >= ProgramManager.USERSPACE_PROGRAMS_START)
                        {
                            var p = new ProgramBlock();
                            p.Address = program.Address;
                            p.Name = program.Name;
                            p.Description = program.Description;
                            newProgramList.Add(p);
                        }
                    }
                    newProgramList.Sort(delegate(ProgramBlock p1, ProgramBlock p2)
                    {
                        string c1 = p1.Address.ToString();
                        string c2 = p2.Address.ToString();
                        return c1.CompareTo(c2);
                    });
                    request.ResponseData = newProgramList;
                }
                else if (migCommand.GetOption(0) == "System.ConfigurationRestoreS2")
                {
                    var success = homegenie.BackupManager.RestoreConfiguration(tempFolderPath, migCommand.GetOption(1));
                    request.ResponseData = new ResponseText(success ? "OK" : "ERROR");
                }
                else if (migCommand.GetOption(0) == "System.ConfigurationReset")
                {
                    homegenie.RestoreFactorySettings();
                    request.ResponseData = new ResponseStatus(Status.Ok);
                }
                else if (migCommand.GetOption(0) == "System.ConfigurationBackup")
                {
                    string backupFileName = Path.Combine(Utility.GetTmpFolder(), "homegenie_backup_" + DateTime.Now.ToString("yyyyMMdd_HHmmss") + ".zip");
                    homegenie.BackupManager.BackupConfiguration(backupFileName);
                    byte[] bundleData = File.ReadAllBytes(backupFileName);
                    File.Delete(backupFileName);
                    (request.Context.Data as HttpListenerContext).Response.AddHeader(
                        "Content-Type", "application/octet-stream; charset=utf-8"
                    );
                    (request.Context.Data as HttpListenerContext).Response.AddHeader("Content-Disposition", "attachment; filename=\"" + Path.GetFileName(backupFileName) + "\"");
                    (request.Context.Data as HttpListenerContext).Response.OutputStream.Write(bundleData, 0, bundleData.Length);
                }
                else if (migCommand.GetOption(0) == "System.ConfigurationLoad")
                {
                    homegenie.SoftReload();
                    request.ResponseData = new ResponseStatus(Status.Ok);
                }
                else if (migCommand.GetOption(0) == "System.Info")
                {
                    var port = homegenie.MigService.GetGateway(Gateways.WebServiceGateway)
                        .GetOption(WebServiceGatewayOptions.Port);
                    var host = homegenie.MigService.GetGateway(Gateways.WebServiceGateway)
                        .GetOption(WebServiceGatewayOptions.Host);
                    var passwordProtected = !String.IsNullOrEmpty(homegenie.SystemConfiguration.HomeGenie.Password);
                    var loggingEnabled = homegenie.SystemConfiguration.HomeGenie.EnableLogFile.ToLower().Equals("true");
                    var logFilePath = Path.Combine("log", "homegenie.log");
                    Double? loggingLast = null;
                    if (File.Exists(logFilePath))
                    {
                        loggingLast = Utility.DateToJavascript(File.GetCreationTimeUtc(logFilePath));
                    }
                    Double? loggingPrevious = null;
                    if (File.Exists(logFilePath + ".bak"))
                    {
                        loggingPrevious = Utility.DateToJavascript(File.GetCreationTimeUtc(logFilePath + ".bak"));
                    }
                    var startTime = System.Diagnostics.Process.GetCurrentProcess().StartTime.ToUniversalTime();
                    request.ResponseData = new
                    {
                        Release = homegenie.UpdateChecker.GetCurrentRelease(),
                        Runtime = Environment.Version,
                        Platform = Environment.OSVersion.Platform.ToString(),
                        TimeZoneId = TimeZoneInfo.Local.Id,
                        TimeZone = TimeZoneInfo.Local.StandardName,
                        UtcOffset = TimeZoneInfo.Local.BaseUtcOffset.TotalMinutes + (TimeZoneInfo.Local.IsDaylightSavingTime(DateTime.Now) ? 60 : 0),
                        LocalTime = DateTime.Now.ToString("o"),
                        Process = new
                        {
                            StartTime = Utility.DateToJavascript(startTime)
                        },
                        Configuration = new
                        {
                            Service = new
                            {
                                Port = port != null ? port.Value : "8080",
                                Host = host != null ? host.Value : "*",
                                AuthPassword = passwordProtected,
                                AuthUsername = homegenie.SystemConfiguration.HomeGenie.Username
                            },
                            Logging = new
                            {
                                Enabled = loggingEnabled,
                                LastLog = loggingLast,
                                PreviousLog = loggingPrevious
                            },
                            Location = JsonConvert.DeserializeObject(homegenie.SystemConfiguration.HomeGenie.Location)
                        }
                    };
                }
                break;

            case "Modules.Get":
                if (!string.IsNullOrEmpty(migCommand.GetOption(2)))
                {
                    request.ResponseData = new ResponseStatus(Status.Error, "Unexpected module read option.");
                    break;
                }
                try
                {
                    var module = homegenie.Modules.Find(m => m.Domain == migCommand.GetOption(0) && m.Address == migCommand.GetOption(1));
                    request.ResponseData = module == null ? null : ModuleDiscovery.ModuleJson(module, ModuleDiscovery.PasswordFeatures(homegenie.ProgramManager.Programs.ToArray()), homegenie.VirtualModules);
                }
                catch (Exception ex)
                {
                    request.ResponseData = new ResponseText("ERROR: \n" + ex.Message + "\n\n" + ex.StackTrace);
                }
                break;

            case "Modules.FeaturesGet":
                {
                    var module = homegenie.Modules.Find(m =>
                        m.Domain == migCommand.GetOption(0) && m.Address == migCommand.GetOption(1));
                    if (module != null)
                    {
                        var features = ModuleFeatures.Ensure(module, homegenie.ProgramManager.Programs.ToArray(),
                            homegenie.VirtualModules);
                        var res = new List<ModuleOptions>();
                        foreach (var group in features.GroupBy(item => item.Program))
                        {
                            var p = group.Key;
                            var options = new ModuleOptions
                            {
                                id = p.Address.ToString(),
                                name = p.Name,
                                description = p.Description,
                                items = new List<OptionField>()
                            };
                            foreach (var item in group)
                            {
                                var parameter = item.Parameter;
                                var fieldType = ModuleDiscovery.IsPassword(parameter.FieldType)
                                    ? parameter.FieldType : item.Feature.FieldType;
                                var type = (fieldType ?? "").Split(':');
                                options.items.Add(new OptionField
                                {
                                    pid = options.id,
                                    field = new ModuleField
                                    {
                                        key = parameter.Name,
                                        value = parameter.Value,
                                        timestamp = parameter.UpdateTime.ToString("o")
                                    },
                                    type = new OptionFieldType
                                    {
                                        id = type[0],
                                        options = type.Skip(1).ToList<object>()
                                    },
                                    name = p.Name,
                                    description = item.Feature.Description
                                });
                            }
                            res.Add(options);
                        }
                        res.Sort((left, right) => string.Compare(left.name, right.name, StringComparison.CurrentCulture));
                        // this should be serialized automatically but implicit serialization returns empty items
                        request.ResponseData = JsonConvert.SerializeObject(res);
                    }
                }
                break;
            case "Modules.ParameterGet":
                if (!string.IsNullOrEmpty(migCommand.GetOption(3)))
                {
                    request.ResponseData = new ResponseStatus(Status.Error, "Unexpected module read option.");
                    break;
                }
                try
                {
                    var module = homegenie.Modules.Find(m => m.Domain == migCommand.GetOption(0) && m.Address == migCommand.GetOption(1));
                    var parameter = Utility.ModuleParameterGet(module, migCommand.GetOption(2));
                    if (parameter != null)
                        request.ResponseData = JsonConvert.SerializeObject(parameter, Formatting.Indented);
                    else
                        request.ResponseData = new ResponseStatus(Status.Error, "Unknown parameter '" + migCommand.GetOption(2) + "'");
                }
                catch (Exception ex)
                {
                    request.ResponseData = new ResponseStatus(Status.Error, ex.Message + "\n\n" + ex.StackTrace);
                }
                break;

            case "Modules.ParameterSet":
                string desc = $"Set via API from {remoteEndpoint}";
                try
                {
                    var module = homegenie.Modules.Find(m => m.Domain == migCommand.GetOption(0) && m.Address == migCommand.GetOption(1));
                    if (module != null && module.Domain.StartsWith("MQTT:"))
                    {
                        var domain = module.Domain.Substring(module.Domain.IndexOf(".", StringComparison.Ordinal) + 1);
                        var command = new MigInterfaceCommand(module.Domain.Replace(domain, Domains.HomeAutomation_HomeGenie) + "/Config/Modules.ParameterSet/" + domain + "/" + module.Address + "/", Encoding.UTF8.GetString(request.RequestData));
                        ProgramDynamicApi.TryApiCall(command);
                        request.ResponseData = new ResponseStatus(Status.Ok);
                        return;
                    }
                    if (request.RequestData.Length > 0)
                    {
                        string jsonData = Encoding.UTF8.GetString(request.RequestData);
                        var changes = JsonConvert.DeserializeObject<Dictionary<string, dynamic>>(jsonData);
                        foreach (var kv in changes)
                        {
                            homegenie.RaiseEvent(Domains.HomeGenie_System, module.Domain, module.Address, desc, kv.Key, kv.Value);
                        }
                    }
                    else
                    {
                        homegenie.RaiseEvent(Domains.HomeGenie_System, module.Domain, module.Address, desc, migCommand.GetOption(2), migCommand.GetOption(3));
                    }
                    request.ResponseData = new ResponseStatus(Status.Ok);
                    homegenie.UpdateModulesDatabase();
                }
                catch (Exception ex)
                {
                    request.ResponseData = new ResponseStatus(Status.Error, ex.Message + "\n\n" + ex.StackTrace);
                }
                break;

            case "Modules.ParameterDelete":
                try
                {
                    var module = homegenie.Modules.Find(m => m.Domain == migCommand.GetOption(0) && m.Address == migCommand.GetOption(1));
                    var parameterName = migCommand.GetOption(2);
                    if (parameterName != null)
                    {
                        var count = module.Properties.RemoveAll((param) => param.Name == parameterName);
                        if (count > 0)
                        {
                            request.ResponseData = new ResponseStatus(Status.Ok);
                        }
                        else
                        {
                            request.ResponseData = new ResponseStatus(Status.Error, "Property \"" + parameterName + "\" does not exist.");
                        }
                    }
                    else
                    {
                        request.ResponseData = new ResponseStatus(Status.Error, "Expecting parameter name.");
                    }
                    homegenie.UpdateModulesDatabase();
                }
                catch (Exception ex)
                {
                    request.ResponseData = new ResponseStatus(Status.Error, ex.Message + "\n\n" + ex.StackTrace);
                }
                break;

            case "Modules.StatisticsGet":
                try
                {
                    var module = homegenie.Modules.Find(m => m.Domain == migCommand.GetOption(0) && m.Address == migCommand.GetOption(1));
                    var parameter = Utility.ModuleParameterGet(module, migCommand.GetOption(2));
                    if (parameter != null)
                    {
                        // List is copied to prevent "Collection was modified" errors when serializing to JSON
                        var stats = new ValueStatistics()
                        {
                            History = new TsList<ValueStatistics.StatValue>(parameter.Statistics.History)
                        };
                        if (migCommand.GetOption(3) == "TimeRange")
                        {
                            double minTimestamp = 0;
                            double maxTimestamp = 0;
                            if (stats.History.Count > 0)
                            {
                                minTimestamp = stats.History.Min(sv => sv.UnixTimestamp);
                                maxTimestamp = stats.History.Max(sv => sv.UnixTimestamp);
                            }
                            request.ResponseData = new
                            {
                                Start = (long)Math.Floor(minTimestamp),
                                End = (long)Math.Ceiling(maxTimestamp),
                                Count = stats.History.Count
                            };
                        }
                        else
                        {
                            double startTime = 0;
                            double.TryParse(migCommand.GetOption(3), out startTime);
                            double endTime = 0;
                            double.TryParse(migCommand.GetOption(4), out endTime);
                            if (startTime > 0 && stats.History.Count > 0)
                            {
                                stats.History = new TsList<ValueStatistics.StatValue>(
                                    stats.History
                                        .Where(sv => sv.UnixTimestamp >= startTime && sv.UnixTimestamp <= endTime)
                                        .ToList()
                                );
                            }
                            request.ResponseData = JsonConvert.SerializeObject(stats, Formatting.Indented);
                        }
                    }
                    else
                    {
                        request.ResponseData = new ResponseStatus(Status.Error, "Unknown parameter '" + migCommand.GetOption(2) + "'");
                    }
                }
                catch (Exception ex)
                {
                    request.ResponseData = new ResponseStatus(Status.Error, ex.Message + "\n\n" + ex.StackTrace);
                }
                break;

            case "Modules.List":
                try
                {
                    homegenie.modules_Sort();
                    request.ResponseData = homegenie.GetJsonSerializedModules(migCommand.GetOption(0).ToLower() == "short");
                }
                catch (Exception ex)
                {
                    request.ResponseData = new ResponseStatus(Status.Error, ex.Message + "\n\n" + ex.StackTrace);
                }
                break;

            case "Modules.Save":
                string body = request.RequestText;
                var newModules = JsonConvert.DeserializeObject(body) as JArray;
                for (int i = 0; i < newModules.Count; i++)
                {
                    try
                    {
                        var module = homegenie.Modules.Find(m => m.Address == newModules[i]["Address"].ToString() && m.Domain == newModules[i]["Domain"].ToString());
                        module.Name = newModules[i]["Name"].ToString();
                        //
                        try
                        {
                            module.DeviceType = (ModuleTypes)Enum.Parse(typeof(ModuleTypes), newModules[i]["DeviceType"].ToString(), true);
                        }
                        catch
                        {
                            // TODO: check what's wrong here...
                        }
                        //
                        var moduleProperties = newModules[i]["Properties"] as JArray;
                        for (int p = 0; p < moduleProperties.Count; p++)
                        {
                            string propertyName = moduleProperties[p]["Name"].ToString();
                            string propertyValue = moduleProperties[p]["Value"].ToString();
                            ModuleParameter parameter = null;
                            parameter = module.Properties.Find(delegate(ModuleParameter mp)
                            {
                                return mp.Name == propertyName;
                            });
                            //
                            if (propertyName == Properties.VirtualMeterWatts)
                            {
                                try
                                {
                                    propertyValue = double.Parse(propertyValue.Replace(",", "."), System.Globalization.CultureInfo.InvariantCulture).ToString();
                                }
                                catch
                                {
                                    propertyValue = "0";
                                }
                            }
                            //
                            if (parameter == null)
                            {
                                module.Properties.Add(new ModuleParameter() {
                                    Name = propertyName,
                                    Value = propertyValue
                                });
                            }
                            else
                            {
                                if (moduleProperties[p]["NeedsUpdate"] != null && moduleProperties[p]["NeedsUpdate"].ToString() == "true")
                                {
                                    parameter.Value = propertyValue;
                                }
                            }
                        }
                        request.ResponseData = new ResponseStatus(Status.Ok);
                    }
                    catch (Exception)
                    {
                        request.ResponseData = new ResponseStatus(Status.Error);
                    }
                }
                homegenie.UpdateModulesDatabase();
                break;

            case "Modules.UpdateInfo": // updates Name, Description and optionally device type
                {
                    var data = JsonConvert.DeserializeObject<dynamic>(request.RequestText);
                    var module = homegenie.Modules.Find(m => m.Domain == migCommand.GetOption(0) && m.Address == migCommand.GetOption(1));
                    if (module != null)
                    {
                        module.Name = data.name;
                        module.Description = data.description;
                        try
                        {
                            var deviceType = (ModuleTypes)Enum.Parse(typeof(ModuleTypes), data.type.ToString(), true);
                            if (deviceType != ModuleTypes.Program)
                            {
                                module.DeviceType = deviceType;
                            }
                            else if (module.Domain == Domains.HomeAutomation_HomeGenie_Automation)
                            {
                                var program = homegenie.ProgramManager.Programs.Find((p) => p.Address.ToString() == module.Address);
                                if (program != null)
                                {
                                    program.Name = module.Name;
                                    program.Description = module.Description;
                                    homegenie.UpdateProgramsDatabase();
                                }
                            }
                        }
                        catch(Exception e)
                        {
                            Console.WriteLine(e.Message);
                            // TODO: check what's wrong here...
                        }
                        homegenie.UpdateModulesDatabase();
                        request.ResponseData = new ResponseStatus(Status.Ok);
                    }
                    else
                    {
                        request.ResponseData = new ResponseStatus(Status.Error, "No such module.");
                    }
                }
                break;

            case "Modules.Update":
                var newModule = JsonConvert.DeserializeObject<Module>(request.RequestText);
                var currentModule = homegenie.Modules.Find(p => p.Domain == newModule.Domain && p.Address == newModule.Address);
                //
                if (currentModule == null)
                {
                    homegenie.Modules.Add(newModule);
                }
                else
                {
                    currentModule.Name = newModule.Name;
                    currentModule.Description = newModule.Description;
                    currentModule.DeviceType = newModule.DeviceType;
                    if (newModule.Properties != null)
                    {
                        string description = $"Set via API from {remoteEndpoint}";
                        foreach (var newParameter in newModule.Properties)
                        {
                            var currentParameter = currentModule.Properties.Find(mp => mp.Name == newParameter.Name);
                            if (currentParameter == null)
                            {
                                currentModule.Properties.Add(newParameter);
                                homegenie.RaiseEvent(Domains.HomeGenie_System, currentModule.Domain, currentModule.Address, description, newParameter.Name, newParameter.Value);
                            }
                            // TODO: "NeedsUpdate" field should be deprecated soon
                            else if (newParameter.NeedsUpdate && newParameter.Value != currentParameter.Value)
                            {
                                homegenie.RaiseEvent(Domains.HomeGenie_System, currentModule.Domain, currentModule.Address, description, newParameter.Name, newParameter.Value);
                            }
                        }
                        // look for deleted properties
                        var deletedParameters = new List<ModuleParameter>();
                        foreach (var parameter in currentModule.Properties)
                        {
                            var currentParameter = newModule.Properties.Find(mp => mp.Name == parameter.Name);
                            if (currentParameter == null)
                            {
                                deletedParameters.Add(parameter);
                            }
                        }
                        foreach (var parameter in deletedParameters)
                        {
                            currentModule.Properties.Remove(parameter);
                        }
                        deletedParameters.Clear();
                    }
                }
                homegenie.UpdateModulesDatabase();
                request.ResponseData = new ResponseStatus(Status.Ok);
                break;

            case "Modules.Delete":
                homegenie.Modules.RemoveAll(m => m.Domain == migCommand.GetOption(0) && m.Address == migCommand.GetOption(1));
                homegenie.VirtualModules.RemoveAll(m => m.Domain == migCommand.GetOption(0) && m.Address == migCommand.GetOption(1));
                homegenie.UpdateModulesDatabase();
                request.ResponseData = new ResponseStatus(Status.Ok);
                break;


// TODO: consider deprecating "Stores" API
            case "Stores.List":
                {
                    var module = homegenie.Modules.Find(m => m.Domain == migCommand.GetOption(0) && m.Address == migCommand.GetOption(1));
                    if (module != null)
                    {
                        //module.Stores
                        response = "[";
                        for (int s = 0; s < module.Stores.Count; s++)
                        {
                            response += "{ \"Name\": \"" + Utility.XmlEncode(module.Stores[s].Name) + "\", \"Description\": \"" + Utility.XmlEncode(module.Stores[s].Description) + "\" },";
                        }
                        response = response.TrimEnd(',') + "]";
                        request.ResponseData = response;
                    }
                    else
                    {
                        request.ResponseData = new ResponseStatus(Status.Error);
                    }
                }
                break;

            case "Stores.Delete":
                break;

            case "Stores.ItemList":
                {
                    var module = homegenie.Modules.Find(m => m.Domain == migCommand.GetOption(0) && m.Address == migCommand.GetOption(1));
                    if (module != null)
                    {
                        response = "[";
                        var store = new StoreHelper(module.Stores, migCommand.GetOption(2));
                        for (int p = 0; p < store.List.Count; p++)
                        {
                            response += "{ \"Name\": \"" + Utility.XmlEncode(store.List[p].Name) + "\", \"Description\": \"" + Utility.XmlEncode(store.List[p].Description) + "\" },";
                        }
                        response = response.TrimEnd(',') + "]";
                        request.ResponseData = response;
                    }
                    else
                    {
                        request.ResponseData = new ResponseStatus(Status.Error);
                    }
                }
                break;

            case "Stores.ItemDelete":
                {
                    var module = homegenie.Modules.Find(m => m.Domain == migCommand.GetOption(0) && m.Address == migCommand.GetOption(1));
                    if (module != null)
                    {
                        var name = migCommand.GetOption(3);
                        var store = new StoreHelper(module.Stores, migCommand.GetOption(2));
                        store.List.RemoveAll(i => i.Name == name);
                        request.ResponseData = new ResponseStatus(Status.Ok);
                    }
                    else
                    {
                        request.ResponseData = new ResponseStatus(Status.Error);
                    }
                }
                break;

            case "Stores.ItemGet":
                {
                    var module = homegenie.Modules.Find(m => m.Domain == migCommand.GetOption(0) && m.Address == migCommand.GetOption(1));
                    if (module != null)
                    {
                        var store = new StoreHelper(module.Stores, migCommand.GetOption(2));
                        request.ResponseData = store.Get(migCommand.GetOption(3));
                    }
                    else
                    {
                        request.ResponseData = new ResponseStatus(Status.Error);
                    }
                }
                break;

            case "Stores.ItemSet":
                {
                    // value is the POST body
                    string itemData = request.RequestText;
                    var module = homegenie.Modules.Find(m => m.Domain == migCommand.GetOption(0) && m.Address == migCommand.GetOption(1));
                    if (module != null)
                    {
                        var store = new StoreHelper(module.Stores, migCommand.GetOption(2));
                        store.Get(migCommand.GetOption(3)).Value = itemData;
                        request.ResponseData = new ResponseStatus(Status.Ok);
                    }
                    else
                    {
                        request.ResponseData = new ResponseStatus(Status.Error);
                    }
                }
                break;



            case "Groups.ModulesList":
                var theGroup = homegenie.Groups.Find(z => z.Name.ToLower() == migCommand.GetOption(0).Trim().ToLower());
                if (theGroup != null)
                {
                    string jsonmodules = "[";
                    var passwords = ModuleDiscovery.PasswordFeatures(homegenie.ProgramManager.Programs.ToArray());
                    for (int m = 0; m < theGroup.Modules.Count; m++)
                    {
                        var groupModule = homegenie.Modules.Find(mm => mm.Domain == theGroup.Modules[m].Domain && mm.Address == theGroup.Modules[m].Address);
                        if (groupModule != null)
                        {
                            jsonmodules += ModuleDiscovery.ModuleJson(groupModule, passwords, homegenie.VirtualModules) + ",\n";
                        }
                    }
                    jsonmodules = jsonmodules.TrimEnd(',', '\n');
                    jsonmodules += "]";
                    request.ResponseData = jsonmodules;
                }
                else
                {
                    request.ResponseData = new ResponseStatus(Status.Error);
                }
                break;
            case "Groups.List":
                try
                {
                    request.ResponseData = homegenie.GetGroups(migCommand.GetOption(0));
                }
                catch (Exception ex)
                {
                    request.ResponseData = new ResponseStatus(Status.Error, ex.Message + "\n\n" + ex.StackTrace);
                }
                break;

            case "Groups.Rename":
                {
                    string groupType = migCommand.GetOption(0); // 'Automation' or 'Control'
                    string oldName = migCommand.GetOption(1);
                    string newName = request.RequestText;
                    var currentGroup = homegenie.GetGroups(groupType).Find(g => g.Name == oldName);
                    var newGroup = homegenie.GetGroups(groupType).Find(g => g.Name == newName);
                    // ensure that the new group name is not already defined
                    if (newGroup == null && currentGroup != null)
                    {
                        currentGroup.Name = newName;
                        homegenie.UpdateGroupsDatabase(groupType);
                        request.ResponseData = new ResponseStatus(Status.Ok);
                    }
                    else
                    {
                        request.ResponseData = new ResponseStatus(Status.Error, "Group '" + newName + "' already exists.");
                    }
                }
                break;

            case "Groups.Sort":
                {
                    string groupType = migCommand.GetOption(0); // 'Automation' or 'Control'
                    var newGroupList = new List<Group>();
                    string[] newPositionOrder =
                        request.RequestText.Split(new[] {';'}, StringSplitOptions.RemoveEmptyEntries);
                    for (int i = 0; i < newPositionOrder.Length; i++)
                    {
                        newGroupList.Add(homegenie.GetGroups(groupType)[int.Parse(newPositionOrder[i])]);
                    }
                    homegenie.GetGroups(groupType).Clear();
                    homegenie.GetGroups(groupType).RemoveAll(g => true);
                    homegenie.GetGroups(groupType).AddRange(newGroupList);
                    homegenie.UpdateGroupsDatabase(groupType);
                    try
                    {
                        request.ResponseData = homegenie.GetGroups(groupType);
                    }
                    catch (Exception ex)
                    {
                        request.ResponseData = new ResponseStatus(Status.Error, ex.Message + "\n\n" + ex.StackTrace);
                    }
                }
                break;

            case "Groups.SortModules":
                {
                    string groupType = migCommand.GetOption(0); // 'Automation' or 'Control'
                    string groupName = migCommand.GetOption(1);
                    Group sortGroup = null;
                    sortGroup = homegenie.GetGroups(groupType).Find(zn => zn.Name == groupName);
                    if (sortGroup != null)
                    {
                        var newModulesReference = new List<ModuleReference>();
                        string[] newPositionOrder =
                            request.RequestText.Split(new[] {';'}, StringSplitOptions.RemoveEmptyEntries);
                        for (int i = 0; i < newPositionOrder.Length; i++)
                        {
                            newModulesReference.Add(sortGroup.Modules[int.Parse(newPositionOrder[i])]);
                        }

                        sortGroup.Modules.Clear();
                        sortGroup.Modules = newModulesReference;
                        homegenie.UpdateGroupsDatabase(groupType);
                    }
                    try
                    {
                        request.ResponseData = homegenie.GetGroups(groupType);
                    }
                    catch (Exception ex)
                    {
                        request.ResponseData = new ResponseStatus(Status.Error, ex.Message + "\n\n" + ex.StackTrace);
                    }
                }
                break;

            case "Groups.Add":
                string newGroupName = request.RequestText;
                if (newGroupName.Trim().Length > 0)
                {
                    string groupType = migCommand.GetOption(0); // 'Automation' or 'Control'
                    var existingGroup = homegenie.GetGroups(groupType).Find((g) => g.Name == newGroupName);
                    if (existingGroup == null)
                    {
                        homegenie.GetGroups(groupType).Add(new Group() { Name = newGroupName });
                        homegenie.UpdateGroupsDatabase(groupType);//write groups
                        request.ResponseData = new ResponseStatus(Status.Ok);
                    }
                    else
                    {
                        request.ResponseData = new ResponseStatus(Status.Error, "Group '" + newGroupName + "' already exists.");
                    }
                }
                else
                {
                    request.ResponseData = new ResponseStatus(Status.Error, "Group name cannot be empty.");
                }
                break;

            case "Groups.Delete":
                {
                    string groupType = migCommand.GetOption(0); // 'Automation' or 'Control'
                    string deletedGroupName = request.RequestText;
                    Group deletedGroup = null;
                    try
                    {
                        deletedGroup = homegenie.GetGroups(groupType).Find(zn => zn.Name == deletedGroupName);
                    }
                    catch
                    {
                    }

                    //
                    if (deletedGroup != null)
                    {
                        homegenie.GetGroups(groupType).Remove(deletedGroup);
                        homegenie.UpdateGroupsDatabase(groupType); //write groups
                        if (groupType.ToLower() == "automation")
                        {
                            var groupPrograms =
                                homegenie.ProgramManager.Programs.FindAll(p =>
                                    p.Group.ToLower() == deletedGroup.Name.ToLower());
                            if (groupPrograms != null)
                            {
                                // delete group association from programs
                                foreach (ProgramBlock program in groupPrograms)
                                {
                                    program.Group = "";
                                }
                            }
                        }

                        request.ResponseData = new ResponseStatus(Status.Ok);
                    }
                    else
                    {
                        request.ResponseData = new ResponseStatus(Status.Error, "Group with name '" + deletedGroupName + "' not found.");
                    }
                }
                break;

            case "Groups.Save":
                {
                    string groupType = migCommand.GetOption(0); // 'Automation' or 'Control'
                    string jsonGroups = request.RequestText;
                    var newGroups = JsonConvert.DeserializeObject<List<Group>>(jsonGroups);
                    for (int i = 0; i < newGroups.Count; i++)
                    {
                        try
                        {
                            var group = homegenie.Groups.Find(z => z.Name == newGroups[i].Name);
                            group.Modules.Clear();
                            newGroups[i].Modules.RemoveAll((mr) => mr.Address == null || mr.Domain == null);
                            group.Modules = newGroups[i].Modules;
                        }
                        catch(Exception e)
                        {
                            Console.WriteLine(e);
                            // TODO: report exception
                        }
                    }
                    homegenie.UpdateGroupsDatabase(groupType); //write groups
                    request.ResponseData = new ResponseStatus(Status.Ok);
                }
                break;

// TODO: deprecate Wallpaper API
            case "Groups.WallpaperList":
                List<string> wallpaperList = new List<string>();
                var images = Directory.GetFiles(groupWallpapersPath);
                for (int i = 0; i < images.Length; i++)
                {
                    wallpaperList.Add(Path.GetFileName(images[i]));
                }
                request.ResponseData = wallpaperList;

                break;

            case "Groups.WallpaperAdd":
                {
                    string wallpaperFile = "";
                    try
                    {
                        var upload = new MultipartParser(request.RequestData);

                        if (upload.Success)
                        {
                            string destination = GetWallpaperFilePath(
                                upload.Filename);

                            Directory.CreateDirectory(
                                Path.GetDirectoryName(destination));

                            destination = GetWallpaperFilePath(upload.Filename);

                            File.WriteAllBytes(destination, upload.FileContents);
                            wallpaperFile = destination;
                        }
                    }
                    catch (Exception e)
                    {
                        Console.WriteLine(e);
                    }

                    request.ResponseData = new ResponseText(
                        Path.GetFileName(wallpaperFile));
                }
                break;

            case "Groups.WallpaperSet":
                {
                    string wpGroupName = migCommand.GetOption(0);
                    var wpGroup = homegenie.GetGroups(migCommand.GetOption(0)).Find(g => g.Name == wpGroupName);
                    if (wpGroup != null)
                    {
                        wpGroup.Wallpaper = migCommand.GetOption(1);
                        homegenie.UpdateGroupsDatabase("Control");
                    }
                    request.ResponseData = new ResponseStatus(Status.Ok);
                }
                break;

            case "Groups.WallpaperDelete":
                {
                    string wallpaperFile = migCommand.GetOption(0);
                    wallpaperFile = GetWallpaperFilePath(
                        Path.GetFileName(wallpaperFile));
                    if (File.Exists(wallpaperFile))
                    {
                        File.Delete(wallpaperFile);
                    }
                    request.ResponseData = new ResponseStatus(Status.Ok);
                }
                break;

            case "Widgets.Preinstall":
                try
                {
                    WidgetRepository.Preinstall(widgetBasePath, tempFolderPath, new WidgetProgramStore(homegenie));
                    request.ResponseData = new ResponseStatus(Status.Ok);
                }
                catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                break;

            case "Widgets.RepositoryVersions":
                try { request.ResponseData = WidgetRepository.Versions(widgetBasePath); }
                catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                break;

            case "Widgets.RepositoryArchive":
                try
                {
                    var selection = JObject.Parse(request.RequestText ?? "");
                    var archiveBytes = WidgetRepository.DownloadArchive((string)selection["id"], (string)selection["version"])
                        .GetAwaiter().GetResult();
                    var archiveResponse = ((HttpListenerContext)request.Context.Data).Response;
                    archiveResponse.ContentType = "application/zip";
                    archiveResponse.OutputStream.Write(archiveBytes, 0, archiveBytes.Length);
                }
                catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                break;

            case "Widgets.RepositoryUpdate":
                try
                {
                    var selection = JObject.Parse(request.RequestText ?? "");
                    request.ResponseData = WidgetRepository.Update(widgetBasePath, (string)selection["id"],
                        (string)selection["version"], (string)selection["installed"], (string)selection["confirmation"])
                        .GetAwaiter().GetResult();
                }
                catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                break;

            case "Widgets.RepositoryInstall":
                try
                {
                    var selection = JObject.Parse(request.RequestText ?? "");
                    var path = WidgetRepository.Install(widgetBasePath, (string)selection["id"], (string)selection["version"])
                        .GetAwaiter().GetResult();
                    request.ResponseData = new { path };
                }
                catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                break;

            case "Widgets.PreviewInfo":
            case "Widgets.SavePreview":
                try
                {
                    var input = JObject.Parse(request.RequestText ?? "");
                    string component = (string)input["component"];
                    request.ResponseData = migCommand.Command == "Widgets.SavePreview"
                        ? WidgetPreview.Save(widgetBasePath, component, (string)input["webp"], (string)input["revision"])
                        : WidgetPreview.Info(widgetBasePath, component);
                }
                catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                break;

            case "Widgets.BoundModules":
                try
                {
                    var component = (string)JObject.Parse(request.RequestText ?? "")["component"];
                    var file = new FileInfo(GetWidgetFilePath(component, "js"));
                    if (file.Length > 1024 * 1024) throw new InvalidDataException("Widget controller too large.");
                    var boundModules = WidgetCatalog.ReadBoundModules(File.ReadAllText(file.FullName), out var moduleSelect);
                    request.ResponseData = new { boundModules, moduleSelect };
                }
                catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                break;

            case "Widgets.DashboardList":
                var dashboardIds = WidgetCatalog.ListDashboardWidgets(widgetBasePath, out var hybridIds);
                request.ResponseData = migCommand.GetOption(0) == "capabilities"
                    ? (object)new { dashboards = dashboardIds, hybrids = hybridIds }
                    : dashboardIds;
                break;

            case "Widgets.List":
                var widgetsList = WidgetCatalog.ListWidgets(widgetBasePath).ToList();
                widgetsList.Sort((w1, w2) => String.Compare(w1, w2, StringComparison.Ordinal) + (w1.IndexOf("/", StringComparison.Ordinal) - w2.IndexOf("/", StringComparison.Ordinal)));
                if (migCommand.GetOption(0) == "packages")
                {
                    request.ResponseData = new {
                        widgets = widgetsList,
                        packages = WidgetPackageIdentity.ListPackages(Utility.GetDataFolder(), widgetsList)
                    };
                }
                else request.ResponseData = widgetsList;
                /*
                var groups = Directory.GetDirectories(widgetBasePath);
                for (int d = 0; d < groups.Length; d++)
                {
                    var categories = Directory.GetDirectories(groups[d]);
                    for (int c = 0; c < categories.Length; c++)
                    {
                        var widgets = Directory.GetFiles(categories[c], "*.js");
                        var group = groups[d].Replace(widgetBasePath, "").Substring(1);
                        var category = categories[c].Replace(groups[d], "").Substring(1);
                        for (int w = 0; w < widgets.Length; w++)
                        {
                            widgetsList.Add(group + "/" + category + "/" + Path.GetFileNameWithoutExtension(widgets[w]));
                        }
                    }
                }
                request.ResponseData = widgetsList;
                */
                break;

            case "Widgets.Add":
                {
                    var status = Status.Error;
                    string widgetId = migCommand.GetOption(0); // eg. homegenie/generic/dimmer
                    if (!String.IsNullOrWhiteSpace(widgetId))
                    {
                        WidgetProgramFiles.CheckWidgetPath(widgetId.Replace('\\', '/'));
                        // Validate all destinations before creating directories.
                        var htmlFile = GetWidgetFilePath(widgetId, "html");
                        var cssFile = GetWidgetFilePath(widgetId, "css");
                        var jsFile = GetWidgetFilePath(widgetId, "js");

                        Directory.CreateDirectory(Path.GetDirectoryName(htmlFile));

                        // Recheck after creating directories.
                        htmlFile = GetWidgetFilePath(widgetId, "html");
                        cssFile = GetWidgetFilePath(widgetId, "css");
                        jsFile = GetWidgetFilePath(widgetId, "js");

                        string baseName = GetWidgetFileBaseName(widgetId);
                        if (!File.Exists(htmlFile) && !File.Exists(cssFile) && !File.Exists(jsFile))
                        {
                            try
                            {
                                File.Copy(Path.Combine(widgetBasePath, ".template.html"), htmlFile);
                                File.Copy(Path.Combine(widgetBasePath, ".template.css"), cssFile);
                                //File.Copy(Path.Combine(widgetBasePath, ".template.js"), jsFile);
                                var jsTemplate = File.ReadAllText(Path.Combine(widgetBasePath, ".template.js"));
                                var className = Utility.ToCamelCase(baseName);
                                className = char.ToUpper(className[0]) + className.Substring(1);
                                jsTemplate = jsTemplate.Replace("{{ComponentName}}", className);
                                File.WriteAllText(jsFile, jsTemplate);
                                status = Status.Ok;
                            }
                            catch (Exception e)
                            {
                                Console.WriteLine(e);
                            }
                        }
                    }
                    request.ResponseData = new ResponseStatus(status);
                }
                break;

            case "Widgets.Save":
                lock (WidgetRepository.WriteGate)
                {
                    var status = Status.Error;
                    string widgetData = request.RequestText;
                    string fileType = migCommand.GetOption(0);
                    string widgetPath = migCommand.GetOption(1); // eg. homegenie/generic/dimmer
                    switch (fileType)
                    {
                    // html/css/javascript source
                    case "html":
                    case "js":
                    case "css":
                        string targetPath = GetWidgetFilePath(widgetPath, fileType);

                        // Also validate the second file before modifying the filesystem.
                        string modulePath = fileType == "js"
                            ? GetWidgetFilePath(widgetPath, "module.js")
                            : null;

                        Directory.CreateDirectory(Path.GetDirectoryName(targetPath));

                        // Re-check after the directories have been created.
                        targetPath = GetWidgetFilePath(widgetPath, fileType);

                        using (TextWriter widgetWriter = new StreamWriter(targetPath))
                        {
                            widgetWriter.Write(widgetData);
                        }

                        if (fileType == "js")
                        {
                            string jsModule = WidgetCatalog.CreateModule(widgetBasePath, widgetPath);

                            modulePath = GetWidgetFilePath(widgetPath, "module.js");
                            File.WriteAllText(modulePath, jsModule);
                        }
                        status = Status.Ok;
                        break;
                    case "i18n.json":
                        string catalogPath = GetWidgetFilePath(widgetPath, fileType);
                        string catalog = WidgetCatalog.EscapeTranslationCatalogMarkup(widgetData);
                        if (!WidgetCatalog.IsTranslationCatalog(catalog))
                            break;
                        Directory.CreateDirectory(Path.GetDirectoryName(catalogPath));
                        File.WriteAllText(GetWidgetFilePath(widgetPath, fileType), catalog);
                        status = Status.Ok;
                        break;
                    // image file
                    case "jpg":
                    case "png":
                    case "gif":
                        break;
                    }
                    request.ResponseData = new ResponseStatus(status);
                }
                break;

            case "Widgets.Delete":
                lock (WidgetRepository.WriteGate)
                {
                    try
                    {
                        string widgetId = migCommand.GetOption(0);
                        if (WidgetPackageIdentity.Owner(Utility.GetDataFolder(), widgetId).HasValues)
                            throw new InvalidDataException("Remove this widget from package management.");
                        var reviewedAssets = string.IsNullOrWhiteSpace(request.RequestText) ? null :
                            JObject.Parse(request.RequestText)["assets"]?.ToObject<string[]>();
                        bool deleted = WidgetRepository.DeleteIfInstalled(widgetBasePath, widgetId) ||
                            WidgetArchive.DeleteLocal(widgetBasePath, widgetId, reviewedAssets);
                        request.ResponseData = new ResponseStatus(deleted ? Status.Ok : Status.Error);
                    }
                    catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                }
                break;
            case "Widgets.AssetUpload":
            case "Widgets.AssetDelete":
                {
                    string workspace = null;
                    try
                    {
                        string upload = null;
                        if (migCommand.Command == "Widgets.AssetUpload")
                        {
                            workspace = PackagePathGuard.CreateWorkspace(tempFolderPath);
                            upload = PackagePathGuard.Contained(workspace, "asset.bin");
                            WebServiceUtility.SaveFile(request.RequestData, upload);
                        }
                        else
                        {
                            var confirm = JObject.Parse(request.RequestText ?? "{}")["confirm"];
                            if (confirm?.Type != JTokenType.Boolean || !(bool)confirm)
                                throw new InvalidDataException("Missing delete confirmation.");
                        }
                        WidgetArchive.EditAsset(widgetBasePath, migCommand.GetOption(0), migCommand.GetOption(1),
                            migCommand.GetOption(2), upload, migCommand.GetOption(3) == "folder" ? Utility.GetDataFolder() : null);
                        request.ResponseData = new ResponseStatus(Status.Ok);
                    }
                    catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                    finally
                    {
                        if (workspace != null) PackagePathGuard.RemoveWorkspace(tempFolderPath, workspace);
                    }
                }
                break;
            case "Widgets.DownloadOriginal":
                try
                {
                    var input = JObject.Parse(request.RequestText ?? "");
                    using var original = WidgetPackageIdentity.OpenOriginal(Utility.GetDataFolder(),
                        (string)input["target"], (bool?)input["folder"] == true);
                    var archiveResponse = ((HttpListenerContext)request.Context.Data).Response;
                    archiveResponse.ContentType = "application/zip";
                    archiveResponse.AddHeader("Content-Disposition", "attachment; filename=original.zip");
                    original.CopyTo(archiveResponse.OutputStream);
                }
                catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                break;

            case "Widgets.PackageOwner":
            case "Widgets.DeletePackage":
                try
                {
                    var input = JObject.Parse(request.RequestText ?? "");
                    var target = (string)input["target"];
                    if (migCommand.Command == "Widgets.PackageOwner")
                        request.ResponseData = WidgetPackageIdentity.Owner(Utility.GetDataFolder(), target);
                    else
                        request.ResponseData = homegenie.PackageManager.DeleteWidgetBundle(widgetBasePath, target,
                            (bool?)input["folder"] == true, (string)input["packageId"], (string)input["confirmation"]);
                }
                catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                break;

            case "Widgets.PackageInfo":
                try
                {
                    request.ResponseData = WidgetProgramStore.WidgetLink(Utility.GetDataFolder(),
                        migCommand.GetOption(0), migCommand.GetOption(1));
                }
                catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                break;

            case "Widgets.ArchiveInfo":
                try
                {
                    var input = JObject.Parse(request.RequestText ?? "");
                    request.ResponseData = WidgetPackageIdentity.Info(widgetBasePath, (string)input["target"],
                        (bool?)input["folder"] == true, homegenie.ProgramManager.ProgramGet);
                }
                catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                break;

            case "Widgets.ExportSelection":
            case "Widgets.ExportFolder":
            case "Widgets.Export":
                {
                    string workspace = PackagePathGuard.CreateWorkspace(tempFolderPath);
                    try
                    {
                        string widgetId;
                        string[] selected = null;
                        JObject metadata = null;
                        JToken widgetAutomation = null;
                        bool folder = migCommand.Command == "Widgets.ExportFolder";
                        if (migCommand.Command == "Widgets.ExportSelection")
                        {
                            var input = JObject.Parse(request.RequestText ?? "");
                            widgetId = (string)input["target"];
                            folder = (bool?)input["folder"] == true;
                            if (input["files"] is not JArray files || files.Any(f => f.Type != JTokenType.String))
                                throw new InvalidDataException("Invalid widget selection.");
                            selected = files.Values<string>().ToArray();
                            widgetAutomation = input["automation"];
                            metadata = input["metadata"] as JObject ?? throw new InvalidDataException("Missing entry point.");
                        }
                        else
                        {
                            widgetId = migCommand.GetOption(0);
                            if (folder) metadata = new JObject { ["path"] = migCommand.GetOption(1) };
                        }
                        string widgetBundle = PackagePathGuard.Contained(workspace, "widget.zip");
                        homegenie.PackageManager.ExportWidgetBundle(widgetBasePath, widgetId, folder, widgetBundle,
                            selected, metadata, widgetAutomation);
                        byte[] bundleData = File.ReadAllBytes(widgetBundle);
                        var httpContext = request.Context.Data as HttpListenerContext;

                        httpContext.Response.AddHeader(
                            "Content-Type",
                            "application/octet-stream; charset=utf-8");

                        httpContext.Response.AddHeader(
                            "Content-Disposition",
                            "attachment; filename=\"" +
                            widgetId.Replace('/', '_') + ".zip\"");

                        httpContext.Response.OutputStream.Write(
                            bundleData, 0, bundleData.Length);
                    }
                    catch (Exception e) when (e is InvalidDataException or Newtonsoft.Json.JsonException)
                    {
                        request.ResponseData = new ResponseStatus(Status.Error, e.Message);
                    }
                    finally
                    {
                        PackagePathGuard.RemoveWorkspace(tempFolderPath, workspace);
                    }
                }
                break;

            case "Widgets.ImportPreview":
            case "Widgets.ImportConfirm":
            case "Widgets.Import":
                {
                    string workspace = PackagePathGuard.CreateWorkspace(tempFolderPath);
                    try
                    {
                        string archiveFile = PackagePathGuard.Contained(
                            workspace, "widget.zip");

                        string importPath = PackagePathGuard.Contained(
                            workspace, "contents");

                        WebServiceUtility.SaveFile(request.RequestData, archiveFile);

                        if (migCommand.Command == "Widgets.Import")
                        {
                            bool success = homegenie.PackageManager.WidgetImport(archiveFile, importPath);
                            request.ResponseData = new ResponseStatus(success ? Status.Ok : Status.Error);
                        }
                        else
                        {
                            bool preview = migCommand.Command == "Widgets.ImportPreview";
                            var reviewToken = preview ? null : migCommand.GetOption(0);
                            if (!preview && string.IsNullOrEmpty(reviewToken))
                                throw new InvalidDataException("Missing import confirmation.");
                            var install = preview ? null : migCommand.GetOption(1);
                            var selectedPrograms = preview ? null : migCommand.GetOption(2);
                            if ((!string.IsNullOrEmpty(install) || !string.IsNullOrEmpty(selectedPrograms)) &&
                                (install != "install" || string.IsNullOrEmpty(selectedPrograms)))
                                throw new InvalidDataException("Missing program installation confirmation.");
                            request.ResponseData = homegenie.PackageManager.ReviewWidgetBundle(
                                widgetBasePath, archiveFile, importPath, preview, reviewToken, selectedPrograms);
                        }
                    }
                    catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                    finally
                    {
                        PackagePathGuard.RemoveWorkspace(tempFolderPath, workspace);
                    }
                }
                break;

            case "Widgets.Parse":
                {
                    string widgetData = request.RequestText;
                    var parser = new JavaScriptParser();
                    try
                    {
                        request.ResponseData = new ResponseStatus(Status.Ok);
                        parser.ParseScript(widgetData);
                    }
                    catch (ParserException e)
                    {
                        request.ResponseData = new ResponseStatus(Status.Error, JsonConvert.SerializeObject(e.Error));
                    }
                }
                break;

            #region New PackageManager API

            case "Packages.UpdateHistory":
                try { request.ResponseData = homegenie.PackageManager.GetProgramUpdateHistory(); }
                catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                break;

            case "Packages.UpdateClean":
                try { request.ResponseData = homegenie.PackageManager.CleanProgramUpdateBackups(); }
                catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                break;

            case "Packages.UpdateNotice":
                try { request.ResponseData = homegenie.PackageManager.GetProgramUpdateNotice() ?? (object)new ResponseStatus(Status.Ok); }
                catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                break;

            case "Packages.UpdateStatus":
                try { request.ResponseData = homegenie.PackageManager.GetProgramUpdateJob(string.IsNullOrEmpty(migCommand.GetOption(0)) ? null : migCommand.GetOption(0)) ?? (object)new ResponseStatus(Status.Ok); }
                catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                break;

            case "Packages.UpdatePrograms":
                try {
                    var updateRequest = JObject.Parse(request.RequestText);
                    request.ResponseData = homegenie.PackageManager.StartProgramUpdateJob(
                        (string)updateRequest["fingerprint"], (string)updateRequest["requestId"], (string)updateRequest["retryOf"]);
                } catch (Exception e) { request.ResponseData = new ResponseStatus(Status.Error, e.Message); }
                break;

            case "Packages.Updates":
                request.ResponseData = homegenie.PackageManager.GetProgramUpdates();
                break;

            case "Packages.List":
                request.ResponseData = homegenie.PackageManager.GetPackagesList();
                break;

            case "Packages.Bundle":
                var packageInfo = JsonConvert.DeserializeObject<PackageData>(request.RequestText);
                string bundleFile = homegenie.PackageManager.CreatePackage(packageInfo);
                if (bundleFile != null)
                {
                    request.ResponseData = File.ReadAllBytes(bundleFile);
                    File.Delete(bundleFile);
                }
                else
                {
                    request.ResponseData = new ResponseStatus(Status.Error);
                }
                break;

            case "Packages.Upload":
            {
                try
                {
                    request.ResponseData = homegenie.PackageManager.UploadPackage(request.RequestData, migCommand.GetOption(0));
                }
                catch (InvalidDataException e)
                {
                    request.ResponseData = new ResponseStatus(Status.Error, e.Message);
                }
            }
            break;

            case "Packages.Install":
            {
                var repository = migCommand.GetOption(0);
                var package = migCommand.GetOption(1);
                var installList = new List<string>();
                if (!String.IsNullOrEmpty(request.RequestText))
                {
                    installList = JsonConvert.DeserializeObject<List<string>>(request.RequestText);
                }
                if (homegenie.PackageManager.InstallPackage(repository, package, installList))
                {
                    request.ResponseData = new ResponseStatus(Status.Ok);
                }
                else
                {
                    request.ResponseData = new ResponseStatus(Status.Error);
                }
            }
            break;

            case "Packages.Uninstall":
            {
                var repository = migCommand.GetOption(0);
                var package = migCommand.GetOption(1);
                if (homegenie.PackageManager.UninstallPackage(repository, package))
                {
                    request.ResponseData = new ResponseStatus(Status.Ok);
                }
                else
                {
                    request.ResponseData = new ResponseStatus(Status.Error);
                }
            }
            break;

            #endregion


            // TODO: Following Old Package Manager API TO BE DEPRECATED

            #region Old Package Manager API

            case "Package.Get":
                {
                    string pkgFolderUrl = migCommand.GetOption(0);
                    var pkg = homegenie.PackageManager.GetInstalledPackageOld(pkgFolderUrl);
                    request.ResponseData = pkg;
                }
                break;

            case "Package.List":
                // TODO: get the list of installed packages...
                break;

            case "Package.Install":
                {
                    string pkgFolderUrl = migCommand.GetOption(0);
                    string installFolder = Path.Combine(tempFolderPath, "pkg");
                    bool success = homegenie.PackageManager.InstallPackageOld(pkgFolderUrl, installFolder);
                    if (success)
                    {
                        homegenie.UpdateProgramsDatabase();
                        homegenie.SaveData();
                    }
                    // TODO: convert to ResponseStatus !!!
                    request.ResponseData = new ResponseText(success ? "OK" : "ERROR");
                }
                break;

            case "Package.Uninstall":
                // TODO: uninstall a package....
                request.ResponseData = new ResponseStatus(Status.Error);
                break;

            #endregion

            }
        }

        private void RestartService()
        {
            Task.Run(() =>
            {
                Thread.Sleep(1000);
                Program.Quit(true);
            });
        }

        private string GetWidgetFilePath(string widgetId, string extension)
        {
            if (string.IsNullOrWhiteSpace(widgetId))
                throw new InvalidDataException("Invalid widget ID.");

            // Gli ID widget usano "/" come separatore logico.
            string[] parts = widgetId.Split('/');
            foreach (string part in parts)
                PackagePathGuard.Segment(part);

            if (extension != "html" &&
                extension != "css" &&
                extension != "js" &&
                extension != "module.js" &&
                extension != "i18n.json")
                throw new InvalidDataException("Invalid widget file extension.");

            return PackagePathGuard.Contained(
                widgetBasePath,
                widgetId + "." + extension);
        }

        private string GetWidgetFolderPath(string widgetId)
        {
            string[] widgetParts = widgetId.Split('/');
            string[] folderParts = widgetParts
                .Take(widgetParts.Length - 1)
                .ToArray();

            return folderParts.Length == 0
                ? string.Empty
                : Path.Combine(folderParts);
        }

        private string GetWidgetFileBaseName(string widgetId)
        {
            string[] widgetParts = widgetId.Split('/');
            return widgetParts.Last();
        }

        private string GetWallpaperFilePath(string filename)
        {
            PackagePathGuard.Segment(filename);

            string relativePath = Path.GetRelativePath(
                AppDomain.CurrentDomain.BaseDirectory,
                Path.Combine(groupWallpapersPath, filename));

            return PackagePathGuard.Contained(
                AppDomain.CurrentDomain.BaseDirectory,
                relativePath);
        }

    }
}
