using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Net;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using System.Windows.Forms;
using Microsoft.Win32;

namespace CursorLegendsInstaller;

internal static class NativeMethods
{
    public const uint SPI_SETCURSORS = 0x0057;
    public const uint SPIF_UPDATEINIFILE = 0x01;
    public const uint SPIF_SENDCHANGE = 0x02;

    [DllImport("user32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    public static extern bool SystemParametersInfo(uint uiAction, uint uiParam, IntPtr pvParam, uint fWinIni);

    [DllImport("user32.dll")]
    public static extern IntPtr GetCursor();
}

internal sealed class SchemeMetadata
{
    public string schemeSlug { get; set; } = "custom-cursor";
    public string cursorName { get; set; } = "CURSOR LEGENDS Pack";
    public bool isWhipPack { get; set; } = false;
}

internal sealed class InstalledPackInfo
{
    public string slug { get; init; } = string.Empty;
    public string name { get; init; } = string.Empty;
    public int fileCount { get; init; }
    public bool hasWhip { get; init; }
    public bool isActive { get; init; }
    public string folder { get; init; } = string.Empty;
}

internal sealed class ActivationVerificationResult
{
    public bool Verified { get; init; }
    public string ActiveScheme { get; init; } = string.Empty;
    public string ActiveArrowPath { get; init; } = string.Empty;
    public string FailureReason { get; init; } = string.Empty;
    public string FixHint { get; init; } = string.Empty;
}

internal sealed class InstallOutcome
{
    public int RoleCount { get; init; }
    public string SchemeTitle { get; init; } = string.Empty;
    public string InstalledDir { get; init; } = string.Empty;
    public string PreviewFile { get; init; } = string.Empty;
    public bool CompanionStarted { get; init; }
    public ActivationVerificationResult Verification { get; init; } = new();
}

internal sealed class BridgeFilePayload
{
    public string filename { get; set; } = string.Empty;
    public string base64 { get; set; } = string.Empty;
}

internal sealed class BridgeActivateRequest
{
    public string slug { get; set; } = string.Empty;
    public string cursorName { get; set; } = string.Empty;
    public bool isWhipPack { get; set; } = false;
    public bool activateWhipCompanion { get; set; } = false;
    public List<BridgeFilePayload>? files { get; set; }
}

internal sealed class BridgeVerifyRequest
{
    public string? slug { get; set; }
}

internal static class CursorRegistryService
{
    public const int BridgePort = 47821;
    private const string RegistryCursorsPath = @"Control Panel\Cursors";
    private const string RegistrySchemesPath = @"Control Panel\Cursors\Schemes";
    private const string UninstallRegPath = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\CursorLegends";
    private const string ProtocolRegPath = @"Software\Classes\cursorlegends";

    public static readonly string AppDataRoot = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "CursorLegends"
    );
    public static readonly string InstalledCursorsDir = Path.Combine(AppDataRoot, "Cursors");
    public static readonly string CompanionInstallPath = Path.Combine(AppDataRoot, "CursorLegendsCompanion.exe");
    public static readonly string BackupFilePath = Path.Combine(AppDataRoot, "original-cursors-backup.json");

    private static readonly string[] ManagedKeys =
    {
        "Arrow", "Hand", "IBeam", "AppStarting", "Wait", "Crosshair",
        "Help", "SizeAll", "SizeNS", "SizeWE", "SizeNWSE", "SizeNESW",
        "NWPen", "UpArrow", "No"
    };

    public static void RegisterCustomProtocol()
    {
        string exePath = Environment.ProcessPath ?? string.Empty;
        if (string.IsNullOrEmpty(exePath)) return;

        using var key = Registry.CurrentUser.CreateSubKey(ProtocolRegPath);
        key.SetValue("", "URL:CURSOR LEGENDS Activation Protocol", RegistryValueKind.String);
        key.SetValue("URL Protocol", "", RegistryValueKind.String);
        using var cmdKey = key.CreateSubKey(@"shell\open\command");
        cmdKey.SetValue("", $"\"{exePath}\" \"%1\"", RegistryValueKind.String);
    }

    public static SchemeMetadata ReadMetadata(string folder)
    {
        string metaPath = Path.Combine(folder, "scheme-meta.json");
        if (!File.Exists(metaPath))
        {
            string? parent = Directory.GetParent(folder)?.FullName;
            if (parent != null)
            {
                string parentMeta = Path.Combine(parent, "scheme-meta.json");
                if (File.Exists(parentMeta)) metaPath = parentMeta;
            }
        }
        if (File.Exists(metaPath))
        {
            try
            {
                var parsed = JsonSerializer.Deserialize<SchemeMetadata>(File.ReadAllText(metaPath));
                if (parsed != null) return parsed;
            }
            catch { /* fallback */ }
        }
        return new SchemeMetadata
        {
            schemeSlug = Path.GetFileName(folder) ?? "custom-cursor"
        };
    }

    public static List<InstalledPackInfo> GetInstalledPacks()
    {
        var list = new List<InstalledPackInfo>();
        if (!Directory.Exists(InstalledCursorsDir)) return list;

        using var regKey = Registry.CurrentUser.OpenSubKey(RegistryCursorsPath, false);
        string activeArrow = Environment.ExpandEnvironmentVariables(regKey?.GetValue("Arrow", "")?.ToString() ?? string.Empty);

        foreach (var dir in Directory.GetDirectories(InstalledCursorsDir))
        {
            var files = Directory.GetFiles(dir, "*.*")
                .Where(f => f.EndsWith(".cur", StringComparison.OrdinalIgnoreCase) || f.EndsWith(".ani", StringComparison.OrdinalIgnoreCase))
                .ToList();
            if (files.Count == 0) continue;

            var meta = ReadMetadata(dir);
            list.Add(new InstalledPackInfo
            {
                slug = Path.GetFileName(dir),
                name = string.IsNullOrWhiteSpace(meta.cursorName) ? Path.GetFileName(dir) : meta.cursorName,
                fileCount = files.Count,
                hasWhip = meta.isWhipPack,
                isActive = activeArrow.StartsWith(dir, StringComparison.OrdinalIgnoreCase),
                folder = dir
            });
        }
        return list;
    }

    public static bool HasValidCursorBinaryHeader(string path)
    {
        if (!File.Exists(path)) return false;
        byte[] bytes = File.ReadAllBytes(path);
        if (bytes.Length < 64) return false;
        string ext = Path.GetExtension(path).ToLowerInvariant();
        if (ext == ".cur") return bytes[0] == 0 && bytes[1] == 0 && bytes[2] == 2 && bytes[3] == 0;
        if (ext == ".ani")
        {
            string riff = Encoding.ASCII.GetString(bytes, 0, 4);
            string acon = Encoding.ASCII.GetString(bytes, 8, 4);
            return riff == "RIFF" && acon == "ACON";
        }
        return false;
    }

    public static ActivationVerificationResult VerifyActivation(
        string? expectedSchemeTitle = null,
        string? expectedSlug = null,
        bool win32Success = true,
        int win32Error = 0)
    {
        using var regKey = Registry.CurrentUser.OpenSubKey(RegistryCursorsPath, false);
        if (regKey == null)
        {
            return new ActivationVerificationResult
            {
                Verified = false,
                FailureReason = @"Windows registry key HKCU\Control Panel\Cursors could not be read.",
                FixHint = "Open Windows Mouse Properties (main.cpl) or retry under your Windows user session."
            };
        }

        string activeScheme = regKey.GetValue("", "")?.ToString() ?? string.Empty;
        string rawArrow = regKey.GetValue("Arrow", "")?.ToString() ?? string.Empty;
        string activeArrow = Environment.ExpandEnvironmentVariables(rawArrow);

        if (!win32Success)
        {
            return new ActivationVerificationResult
            {
                Verified = false,
                ActiveScheme = activeScheme,
                ActiveArrowPath = activeArrow,
                FailureReason = $"Win32 SystemParametersInfo(SPI_SETCURSORS) returned false (Win32 error {win32Error}).",
                FixHint = "Open Windows Mouse Properties (main.cpl), choose the CURSOR LEGENDS scheme, and click Apply."
            };
        }

        if (!string.IsNullOrEmpty(expectedSchemeTitle) && !string.Equals(activeScheme, expectedSchemeTitle, StringComparison.Ordinal))
        {
            return new ActivationVerificationResult
            {
                Verified = false,
                ActiveScheme = activeScheme,
                ActiveArrowPath = activeArrow,
                FailureReason = $"Active scheme in Windows Registry is '{activeScheme}' instead of '{expectedSchemeTitle}'.",
                FixHint = "Re-run INSTALL CURSOR to write the scheme cleanly."
            };
        }

        if (string.IsNullOrWhiteSpace(activeArrow) || !HasValidCursorBinaryHeader(activeArrow))
        {
            return new ActivationVerificationResult
            {
                Verified = false,
                ActiveScheme = activeScheme,
                ActiveArrowPath = activeArrow,
                FailureReason = $"Active Windows Arrow cursor file is missing or invalid: {activeArrow}",
                FixHint = "Re-download the cursor pack so valid .cur/.ani files are copied to %LOCALAPPDATA%\\CursorLegends\\Cursors."
            };
        }

        if (!string.IsNullOrWhiteSpace(expectedSlug))
        {
            string safeSlug = string.Concat(expectedSlug.Select(ch => char.IsLetterOrDigit(ch) || ch == '-' ? ch : '-'));
            string expectedFolder = Path.Combine(InstalledCursorsDir, safeSlug);
            if (!activeArrow.StartsWith(expectedFolder, StringComparison.OrdinalIgnoreCase))
            {
                return new ActivationVerificationResult
                {
                    Verified = false,
                    ActiveScheme = activeScheme,
                    ActiveArrowPath = activeArrow,
                    FailureReason = $"Windows Arrow cursor is set to '{activeArrow}', not pack '{safeSlug}'.",
                    FixHint = $"Click USE THIS CURSOR or INSTALL CURSOR for '{safeSlug}'."
                };
            }
        }

        if (NativeMethods.GetCursor() == IntPtr.Zero)
        {
            return new ActivationVerificationResult
            {
                Verified = false,
                ActiveScheme = activeScheme,
                ActiveArrowPath = activeArrow,
                FailureReason = "Windows GetCursor() returned a null handle.",
                FixHint = "Move your mouse cursor once or click Apply inside main.cpl."
            };
        }

        return new ActivationVerificationResult
        {
            Verified = true,
            ActiveScheme = activeScheme,
            ActiveArrowPath = activeArrow
        };
    }

    public static void BackupExistingSchemeIfNeeded()
    {
        Directory.CreateDirectory(AppDataRoot);
        if (File.Exists(BackupFilePath)) return;

        using var key = Registry.CurrentUser.OpenSubKey(RegistryCursorsPath, false);
        var backup = new Dictionary<string, string?>();
        if (key != null)
        {
            foreach (var name in ManagedKeys)
            {
                backup[name] = key.GetValue(name, null, RegistryValueOptions.DoNotExpandEnvironmentNames) as string;
            }
            backup["Scheme Source"] = key.GetValue("Scheme Source", null)?.ToString();
            backup[""] = key.GetValue("", null) as string;
        }
        File.WriteAllText(BackupFilePath, JsonSerializer.Serialize(backup, new JsonSerializerOptions { WriteIndented = true }));
    }

    public static InstallOutcome InstallCursorPack(string sourceFolder, SchemeMetadata meta, bool startWhipCompanion)
    {
        if (!Directory.Exists(sourceFolder))
            throw new DirectoryNotFoundException($"Cursor folder not found: {sourceFolder}");

        RegisterCustomProtocol();
        BackupExistingSchemeIfNeeded();

        string safeSlug = string.Concat(meta.schemeSlug.Select(ch => char.IsLetterOrDigit(ch) || ch == '-' ? ch : '-'));
        if (string.IsNullOrWhiteSpace(safeSlug)) safeSlug = "active-pack";
        string targetDir = Path.Combine(InstalledCursorsDir, safeSlug);
        Directory.CreateDirectory(targetDir);

        File.WriteAllText(
            Path.Combine(targetDir, "scheme-meta.json"),
            JsonSerializer.Serialize(new SchemeMetadata
            {
                schemeSlug = safeSlug,
                cursorName = meta.cursorName,
                isWhipPack = meta.isWhipPack
            }, new JsonSerializerOptions { WriteIndented = true })
        );

        var files = Directory.GetFiles(sourceFolder, "*.*")
            .Where(f => f.EndsWith(".cur", StringComparison.OrdinalIgnoreCase) || f.EndsWith(".ani", StringComparison.OrdinalIgnoreCase))
            .ToList();

        if (files.Count == 0)
            throw new InvalidOperationException("No .cur or .ani files found in the selected folder.");

        var roleMap = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        string? fallbackNormal = null;

        foreach (var src in files)
        {
            string fileName = Path.GetFileName(src);
            string dest = Path.Combine(targetDir, fileName);
            if (!string.Equals(src, dest, StringComparison.OrdinalIgnoreCase))
            {
                File.Copy(src, dest, overwrite: true);
            }

            string lower = fileName.ToLowerInvariant();
            if ((lower.Contains("pointer") || lower.Contains("hand")) && !roleMap.ContainsKey("Hand")) roleMap["Hand"] = dest;
            else if ((lower.Contains("text") || lower.Contains("ibeam")) && !roleMap.ContainsKey("IBeam")) roleMap["IBeam"] = dest;
            else if ((lower.Contains("working") || lower.Contains("appstarting")) && !roleMap.ContainsKey("AppStarting")) roleMap["AppStarting"] = dest;
            else if ((lower.Contains("loading") || lower.Contains("wait")) && !roleMap.ContainsKey("Wait")) roleMap["Wait"] = dest;
            else if ((lower.Contains("precision") || lower.Contains("cross")) && !roleMap.ContainsKey("Crosshair")) roleMap["Crosshair"] = dest;
            else if (lower.Contains("help") && !roleMap.ContainsKey("Help")) roleMap["Help"] = dest;
            else if (lower.Contains("move") && !roleMap.ContainsKey("SizeAll")) roleMap["SizeAll"] = dest;
            else if ((lower.Contains("vert") || lower.Contains("sizens")) && !roleMap.ContainsKey("SizeNS")) roleMap["SizeNS"] = dest;
            else if ((lower.Contains("horz") || lower.Contains("sizewe")) && !roleMap.ContainsKey("SizeWE")) roleMap["SizeWE"] = dest;
            else if ((lower.Contains("dgn1") || lower.Contains("nwse")) && !roleMap.ContainsKey("SizeNWSE")) roleMap["SizeNWSE"] = dest;
            else if ((lower.Contains("dgn2") || lower.Contains("nesw")) && !roleMap.ContainsKey("SizeNESW")) roleMap["SizeNESW"] = dest;
            else if ((lower.Contains("universal") || lower.Contains("nwpen")) && !roleMap.ContainsKey("NWPen")) roleMap["NWPen"] = dest;
            else if ((lower.Contains("alternate") || lower.Contains("uparrow")) && !roleMap.ContainsKey("UpArrow")) roleMap["UpArrow"] = dest;
            else if (lower.Contains("unavailable") && !roleMap.ContainsKey("No")) roleMap["No"] = dest;
            else if (lower.Contains("normal") && !roleMap.ContainsKey("Arrow")) roleMap["Arrow"] = dest;
            else fallbackNormal ??= dest;
        }

        if (!roleMap.ContainsKey("Arrow") && fallbackNormal != null) roleMap["Arrow"] = fallbackNormal;
        if (!roleMap.ContainsKey("AppStarting") && roleMap.TryGetValue("Wait", out var waitFile)) roleMap["AppStarting"] = waitFile;

        string schemeTitle = $"{meta.cursorName} (CURSOR LEGENDS)";
        using var key = Registry.CurrentUser.CreateSubKey(RegistryCursorsPath);
        key.SetValue("", schemeTitle, RegistryValueKind.String);
        key.SetValue("Scheme Source", 1, RegistryValueKind.DWord);
        foreach (var kv in roleMap)
        {
            key.SetValue(kv.Key, kv.Value, RegistryValueKind.ExpandString);
        }

        using var schemesKey = Registry.CurrentUser.CreateSubKey(RegistrySchemesPath);
        string[] order = { "Arrow", "Help", "AppStarting", "Wait", "Crosshair", "IBeam", "NWPen", "No", "SizeNS", "SizeWE", "SizeNWSE", "SizeNESW", "SizeAll", "UpArrow", "Hand" };
        string schemeCsv = string.Join(",", order.Select(k => roleMap.TryGetValue(k, out var val) ? val : ""));
        schemesKey.SetValue(schemeTitle, schemeCsv, RegistryValueKind.ExpandString);

        RegisterUninstallEntry();
        var (win32Ok, win32Err) = RefreshWindowsCursors();
        var verify = VerifyActivation(schemeTitle, safeSlug, win32Ok, win32Err);
        if (!verify.Verified)
        {
            throw new InvalidOperationException($"{verify.FailureReason} Fix: {verify.FixHint}");
        }

        bool companionStarted = false;
        if (startWhipCompanion)
        {
            string localCompanion = Path.Combine(AppContext.BaseDirectory, "CursorLegendsCompanion.exe");
            if (File.Exists(localCompanion))
            {
                File.Copy(localCompanion, CompanionInstallPath, overwrite: true);
            }
            companionStarted = StartCompanion();
        }

        return new InstallOutcome
        {
            RoleCount = roleMap.Count,
            SchemeTitle = schemeTitle,
            InstalledDir = targetDir,
            PreviewFile = roleMap.TryGetValue("Arrow", out var arrowPath) ? arrowPath : files[0],
            CompanionStarted = companionStarted,
            Verification = verify
        };
    }

    public static void RestoreOriginalCursors()
    {
        using var key = Registry.CurrentUser.CreateSubKey(RegistryCursorsPath);
        if (File.Exists(BackupFilePath))
        {
            var backup = JsonSerializer.Deserialize<Dictionary<string, string?>>(File.ReadAllText(BackupFilePath));
            if (backup != null)
            {
                foreach (var kv in backup)
                {
                    if (kv.Key == "Scheme Source") continue;
                    if (string.IsNullOrEmpty(kv.Value)) key.DeleteValue(kv.Key, false);
                    else key.SetValue(kv.Key, kv.Value, kv.Key == "" ? RegistryValueKind.String : RegistryValueKind.ExpandString);
                }
                RefreshWindowsCursors();
                return;
            }
        }

        key.SetValue("", "Windows Default", RegistryValueKind.String);
        key.SetValue("Arrow", @"%SystemRoot%\cursors\aero_arrow.cur", RegistryValueKind.ExpandString);
        key.SetValue("Hand", @"%SystemRoot%\cursors\aero_link.cur", RegistryValueKind.ExpandString);
        key.SetValue("IBeam", "", RegistryValueKind.String);
        key.SetValue("Wait", @"%SystemRoot%\cursors\aero_busy.ani", RegistryValueKind.ExpandString);
        key.SetValue("AppStarting", @"%SystemRoot%\cursors\aero_working.ani", RegistryValueKind.ExpandString);
        key.SetValue("Crosshair", "", RegistryValueKind.String);
        key.SetValue("Help", @"%SystemRoot%\cursors\aero_helpsel.cur", RegistryValueKind.ExpandString);
        key.SetValue("SizeAll", @"%SystemRoot%\cursors\aero_move.cur", RegistryValueKind.ExpandString);
        key.SetValue("SizeNS", @"%SystemRoot%\cursors\aero_ns.cur", RegistryValueKind.ExpandString);
        key.SetValue("SizeWE", @"%SystemRoot%\cursors\aero_ew.cur", RegistryValueKind.ExpandString);
        key.SetValue("SizeNWSE", @"%SystemRoot%\cursors\aero_nwse.cur", RegistryValueKind.ExpandString);
        key.SetValue("SizeNESW", @"%SystemRoot%\cursors\aero_nesw.cur", RegistryValueKind.ExpandString);
        key.SetValue("NWPen", @"%SystemRoot%\cursors\aero_pen.cur", RegistryValueKind.ExpandString);
        key.SetValue("UpArrow", @"%SystemRoot%\cursors\aero_up.cur", RegistryValueKind.ExpandString);
        key.SetValue("No", @"%SystemRoot%\cursors\aero_unavail.cur", RegistryValueKind.ExpandString);
        RefreshWindowsCursors();
    }

    public static void StopCompanion()
    {
        foreach (var proc in Process.GetProcessesByName("CursorLegendsCompanion"))
        {
            try { proc.Kill(entireProcessTree: true); } catch { /* ignore */ }
        }
    }

    public static bool StartCompanion()
    {
        string exe = File.Exists(CompanionInstallPath)
            ? CompanionInstallPath
            : Path.Combine(AppContext.BaseDirectory, "CursorLegendsCompanion.exe");
        if (!File.Exists(exe)) return false;

        Process.Start(new ProcessStartInfo(exe) { UseShellExecute = true, Arguments = "--minimized" });
        return true;
    }

    public static void UninstallCompletely()
    {
        StopCompanion();
        RestoreOriginalCursors();
        Registry.CurrentUser.DeleteSubKeyTree(ProtocolRegPath, throwOnMissingSubKey: false);
        if (Directory.Exists(AppDataRoot))
        {
            try { Directory.Delete(AppDataRoot, recursive: true); } catch { /* ignore */ }
        }
        Registry.CurrentUser.DeleteSubKeyTree(UninstallRegPath, throwOnMissingSubKey: false);
    }

    private static void RegisterUninstallEntry()
    {
        string exePath = Environment.ProcessPath ?? string.Empty;
        if (string.IsNullOrEmpty(exePath)) return;

        using var uKey = Registry.CurrentUser.CreateSubKey(UninstallRegPath);
        uKey.SetValue("DisplayName", "CURSOR LEGENDS Desktop Cursors");
        uKey.SetValue("Publisher", "CURSOR LEGENDS");
        uKey.SetValue("DisplayVersion", "1.5.0");
        uKey.SetValue("InstallLocation", AppDataRoot);
        uKey.SetValue("UninstallString", $"\"{exePath}\" --uninstall");
        uKey.SetValue("NoModify", 1, RegistryValueKind.DWord);
        uKey.SetValue("NoRepair", 1, RegistryValueKind.DWord);
    }

    public static (bool ok, int err) RefreshWindowsCursors()
    {
        bool ok = NativeMethods.SystemParametersInfo(
            NativeMethods.SPI_SETCURSORS,
            0,
            IntPtr.Zero,
            NativeMethods.SPIF_UPDATEINIFILE | NativeMethods.SPIF_SENDCHANGE
        );
        return (ok, Marshal.GetLastWin32Error());
    }
}

internal static class DesktopBridgeHost
{
    private static void WriteJson(HttpListenerResponse res, int status, object payload)
    {
        byte[] buf = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(payload));
        res.StatusCode = status;
        res.Headers["Access-Control-Allow-Origin"] = "*";
        res.Headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
        res.Headers["Access-Control-Allow-Headers"] = "Content-Type";
        res.Headers["Access-Control-Allow-Private-Network"] = "true";
        res.ContentType = "application/json; charset=utf-8";
        res.ContentLength64 = buf.Length;
        res.OutputStream.Write(buf, 0, buf.Length);
        res.OutputStream.Close();
    }

    public static void Run()
    {
        CursorRegistryService.RegisterCustomProtocol();
        using var listener = new HttpListener();
        listener.Prefixes.Add($"http://127.0.0.1:{CursorRegistryService.BridgePort}/");
        listener.Start();

        var menu = new ContextMenuStrip();
        menu.Items.Add("Open CURSOR LEGENDS Installer", null, (_, _) =>
        {
            string? exe = Environment.ProcessPath;
            if (!string.IsNullOrEmpty(exe)) Process.Start(new ProcessStartInfo(exe) { UseShellExecute = true });
        });
        menu.Items.Add("Restore Default Windows Cursors", null, (_, _) =>
        {
            CursorRegistryService.RestoreOriginalCursors();
            MessageBox.Show("Default Windows cursors restored.", "CURSOR LEGENDS");
        });
        menu.Items.Add("Exit Desktop Bridge", null, (_, _) =>
        {
            listener.Stop();
            Application.Exit();
        });

        using var tray = new NotifyIcon
        {
            Icon = SystemIcons.Application,
            Text = $"CURSOR LEGENDS Windows Bridge (127.0.0.1:{CursorRegistryService.BridgePort})",
            ContextMenuStrip = menu,
            Visible = true
        };

        using var timer = new System.Windows.Forms.Timer { Interval = 50 };
        System.Threading.Tasks.Task<HttpListenerContext>? pending = null;

        timer.Tick += (_, _) =>
        {
            if (!listener.IsListening) return;
            pending ??= listener.GetContextAsync();
            if (!pending.IsCompleted) return;

            var ctx = pending.GetAwaiter().GetResult();
            pending = null;
            var req = ctx.Request;
            var res = ctx.Response;

            if (req.HttpMethod == "OPTIONS")
            {
                WriteJson(res, 200, new { ok = true });
                return;
            }

            try
            {
                string route = req.Url?.AbsolutePath.TrimEnd('/').ToLowerInvariant() ?? string.Empty;
                if (route == "" || route == "/health")
                {
                    var v = CursorRegistryService.VerifyActivation();
                    var packs = CursorRegistryService.GetInstalledPacks();
                    WriteJson(res, 200, new
                    {
                        ok = true,
                        app = "CURSOR LEGENDS Windows Desktop App",
                        version = "1.5.0",
                        osVersion = Environment.OSVersion.VersionString,
                        bridgePort = CursorRegistryService.BridgePort,
                        protocolRegistered = true,
                        activeScheme = v.ActiveScheme,
                        activeArrowPath = v.ActiveArrowPath,
                        activeVerified = v.Verified,
                        installedCount = packs.Count
                    });
                }
                else if (route == "/installed-packs")
                {
                    WriteJson(res, 200, new
                    {
                        ok = true,
                        packs = CursorRegistryService.GetInstalledPacks()
                    });
                }
                else if (route == "/verify")
                {
                    using var sr = new StreamReader(req.InputStream, req.ContentEncoding);
                    string raw = sr.ReadToEnd();
                    var body = string.IsNullOrWhiteSpace(raw) ? null : JsonSerializer.Deserialize<BridgeVerifyRequest>(raw);
                    var v = CursorRegistryService.VerifyActivation(expectedSlug: body?.slug);
                    WriteJson(res, 200, new
                    {
                        ok = v.Verified,
                        verified = v.Verified,
                        activeScheme = v.ActiveScheme,
                        activeArrowPath = v.ActiveArrowPath,
                        osVersion = Environment.OSVersion.VersionString,
                        error = v.FailureReason,
                        fixHint = v.FixHint
                    });
                }
                else if (route == "/activate" && req.HttpMethod == "POST")
                {
                    using var sr = new StreamReader(req.InputStream, req.ContentEncoding);
                    var body = JsonSerializer.Deserialize<BridgeActivateRequest>(sr.ReadToEnd()) ?? new BridgeActivateRequest();
                    string safeSlug = string.Concat(body.slug.Select(ch => char.IsLetterOrDigit(ch) || ch == '-' ? ch : '-'));
                    if (string.IsNullOrWhiteSpace(safeSlug)) safeSlug = "custom-cursor";
                    string cName = string.IsNullOrWhiteSpace(body.cursorName) ? safeSlug : body.cursorName;

                    var consent = MessageBox.Show(
                        $"CURSOR LEGENDS Website requests your permission to install and activate:\n\n  '{cName}'\n\nas your active Windows 10/11 mouse cursor (saved to %LOCALAPPDATA%\\CursorLegends\\Cursors\\{safeSlug}). Proceed?",
                        "CURSOR LEGENDS — Permission Required",
                        MessageBoxButtons.YesNo,
                        MessageBoxIcon.Question
                    );
                    if (consent != DialogResult.Yes)
                    {
                        WriteJson(res, 200, new
                        {
                            ok = false,
                            verified = false,
                            error = "User declined permission in the native Windows prompt.",
                            fixHint = "Click USE THIS CURSOR again and select Yes on the Windows permission prompt."
                        });
                        return;
                    }

                    string targetDir = Path.Combine(CursorRegistryService.InstalledCursorsDir, safeSlug);
                    Directory.CreateDirectory(targetDir);
                    if (body.files != null)
                    {
                        foreach (var f in body.files)
                        {
                            string fn = Path.GetFileName(f.filename);
                            if (string.IsNullOrWhiteSpace(fn)) continue;
                            File.WriteAllBytes(Path.Combine(targetDir, fn), Convert.FromBase64String(f.base64));
                        }
                    }

                    var outcome = CursorRegistryService.InstallCursorPack(targetDir, new SchemeMetadata
                    {
                        schemeSlug = safeSlug,
                        cursorName = cName,
                        isWhipPack = body.isWhipPack
                    }, body.activateWhipCompanion);

                    WriteJson(res, 200, new
                    {
                        ok = true,
                        verified = outcome.Verification.Verified,
                        activeScheme = outcome.SchemeTitle,
                        activeArrowPath = outcome.PreviewFile,
                        roleCount = outcome.RoleCount,
                        companionStarted = outcome.CompanionStarted,
                        osVersion = Environment.OSVersion.VersionString
                    });
                }
                else if (route == "/restore" && req.HttpMethod == "POST")
                {
                    var consent = MessageBox.Show(
                        "Restore your original backed-up Windows mouse cursors?",
                        "CURSOR LEGENDS — Restore Default",
                        MessageBoxButtons.YesNo,
                        MessageBoxIcon.Question
                    );
                    if (consent == DialogResult.Yes)
                    {
                        CursorRegistryService.RestoreOriginalCursors();
                        WriteJson(res, 200, new { ok = true });
                    }
                    else
                    {
                        WriteJson(res, 200, new { ok = false, error = "Cancelled by user." });
                    }
                }
                else
                {
                    WriteJson(res, 404, new { ok = false, error = "Endpoint not found" });
                }
            }
            catch (Exception ex)
            {
                WriteJson(res, 500, new
                {
                    ok = false,
                    verified = false,
                    error = ex.Message,
                    fixHint = "Open the CURSOR LEGENDS Installer and click INSTALL CURSOR, or verify permissions in Windows Mouse Settings."
                });
            }
        };

        timer.Start();
        Application.Run();
    }
}

internal sealed class MainInstallerForm : Form
{
    private readonly Panel _setupPanel = new() { Dock = DockStyle.Fill };
    private readonly Panel _successPanel = new() { Dock = DockStyle.Fill, Visible = false };
    private readonly PictureBox _setupPreview = new() { Location = new Point(24, 58), Size = new Size(96, 96), BorderStyle = BorderStyle.FixedSingle };
    private readonly PictureBox _successPreview = new() { Location = new Point(24, 86), Size = new Size(96, 96), BorderStyle = BorderStyle.FixedSingle };
    private readonly Label _setupNameLbl = new() { Location = new Point(136, 60), Size = new Size(425, 26), Font = new Font("Segoe UI", 12, FontStyle.Bold), ForeColor = Color.White };
    private readonly Label _setupInfoLbl = new() { Location = new Point(136, 90), Size = new Size(425, 62), Font = new Font("Segoe UI", 9), ForeColor = Color.Silver };
    private readonly Label _installedNameLbl = new() { Location = new Point(136, 88), Size = new Size(425, 28), Font = new Font("Segoe UI", 12, FontStyle.Bold), ForeColor = Color.White };
    private readonly Label _installedDetailLbl = new() { Location = new Point(136, 120), Size = new Size(425, 86), Font = new Font("Segoe UI", 9), ForeColor = Color.Silver };
    private readonly ComboBox _installedPacksBox;
    private readonly TextBox _folderBox;
    private readonly CheckBox _whipCompanionChk;
    private readonly Label _statusLabel;
    private readonly Button _disableEffectsBtn;
    private List<InstalledPackInfo> _packs = new();
    private SchemeMetadata _meta = new();

    public MainInstallerForm(string initialFolder)
    {
        Text = "CURSOR LEGENDS — Free Windows 10 & 11 Cursor Activator";
        Size = new Size(600, 520);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(10, 10, 16);
        ForeColor = Color.WhiteSmoke;

        var title = new Label
        {
            Text = "CURSOR LEGENDS — Windows 10 & 11 Cursor Activator",
            Font = new Font("Segoe UI", 12.5f, FontStyle.Bold),
            Location = new Point(24, 18),
            AutoSize = true
        };

        var packsLbl = new Label
        {
            Text = "Switch Between Locally Installed Cursor Packs:",
            Location = new Point(24, 168),
            AutoSize = true
        };

        _installedPacksBox = new ComboBox
        {
            Location = new Point(24, 190),
            Size = new Size(340, 26),
            DropDownStyle = ComboBoxStyle.DropDownList,
            BackColor = Color.FromArgb(24, 24, 34),
            ForeColor = Color.White
        };
        _installedPacksBox.SelectedIndexChanged += (_, _) =>
        {
            int idx = _installedPacksBox.SelectedIndex;
            if (idx >= 0 && idx < _packs.Count) RefreshPreview(_packs[idx].folder);
        };

        var startBridgeBtn = new Button
        {
            Text = "Start Website Bridge",
            Location = new Point(374, 188),
            Size = new Size(190, 28),
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.FromArgb(30, 58, 138),
            ForeColor = Color.White
        };
        startBridgeBtn.Click += (_, _) =>
        {
            CursorRegistryService.RegisterCustomProtocol();
            string? exe = Environment.ProcessPath;
            if (!string.IsNullOrEmpty(exe))
            {
                Process.Start(new ProcessStartInfo(exe, "--bridge") { UseShellExecute = true });
                _statusLabel.ForeColor = Color.LightGreen;
                _statusLabel.Text = $"Website Bridge started on http://127.0.0.1:{CursorRegistryService.BridgePort} and cursorlegends:// protocol registered.";
            }
        };

        var pathLabel = new Label
        {
            Text = "Cursor Package Folder (.cur / .ani):",
            Location = new Point(24, 232),
            AutoSize = true
        };

        _folderBox = new TextBox
        {
            Text = initialFolder,
            Location = new Point(24, 254),
            Size = new Size(435, 26),
            BackColor = Color.FromArgb(24, 24, 34),
            ForeColor = Color.White
        };

        var browseBtn = new Button
        {
            Text = "Browse...",
            Location = new Point(468, 252),
            Size = new Size(96, 28),
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.FromArgb(34, 34, 46)
        };
        browseBtn.Click += (_, _) =>
        {
            using var dlg = new FolderBrowserDialog { SelectedPath = _folderBox.Text };
            if (dlg.ShowDialog() == DialogResult.OK) RefreshPreview(dlg.SelectedPath);
        };

        _whipCompanionChk = new CheckBox
        {
            Text = "Activate optional Leather Whip Desktop Companion overlay (if present)",
            Location = new Point(24, 294),
            Size = new Size(540, 24),
            ForeColor = Color.LightSalmon
        };

        var installBtn = new Button
        {
            Text = "INSTALL CURSOR",
            Location = new Point(24, 334),
            Size = new Size(260, 44),
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.FromArgb(220, 38, 38),
            ForeColor = Color.White,
            Font = new Font("Segoe UI", 10, FontStyle.Bold)
        };
        installBtn.Click += OnInstallClick;

        var restoreBtn = new Button
        {
            Text = "RESTORE DEFAULT",
            Location = new Point(296, 334),
            Size = new Size(166, 44),
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.FromArgb(32, 32, 42)
        };
        restoreBtn.Click += OnRestoreClick;

        var uninstallBtn = new Button
        {
            Text = "Uninstall",
            Location = new Point(470, 334),
            Size = new Size(94, 44),
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.FromArgb(32, 32, 42),
            ForeColor = Color.LightCoral
        };
        uninstallBtn.Click += OnUninstallClick;

        _statusLabel = new Label
        {
            Text = "Free & verified Windows install: existing cursors are backed up and Windows acceptance is verified before confirmation.",
            Location = new Point(24, 396),
            Size = new Size(540, 62),
            ForeColor = Color.LightSkyBlue
        };

        _setupPanel.Controls.AddRange(new Control[]
        {
            title, _setupPreview, _setupNameLbl, _setupInfoLbl,
            packsLbl, _installedPacksBox, startBridgeBtn,
            pathLabel, _folderBox, browseBtn, _whipCompanionChk,
            installBtn, restoreBtn, uninstallBtn, _statusLabel
        });

        // Success Panel
        var successHeadline = new Label
        {
            Text = "CURSOR ACTIVATED SUCCESSFULLY",
            Font = new Font("Segoe UI", 14, FontStyle.Bold),
            ForeColor = Color.FromArgb(74, 222, 128),
            Location = new Point(24, 22),
            AutoSize = true
        };

        var successSub = new Label
        {
            Text = "CURSOR SUCCESSFULLY INSTALLED! Verified active in Windows Registry and Win32 Cursor API.",
            Font = new Font("Segoe UI", 9),
            ForeColor = Color.LightGreen,
            Location = new Point(24, 50),
            AutoSize = true
        };

        var openSettingsBtn = new Button
        {
            Text = "OPEN CURSOR SETTINGS",
            Location = new Point(24, 224),
            Size = new Size(260, 44),
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.FromArgb(37, 99, 235),
            ForeColor = Color.White,
            Font = new Font("Segoe UI", 9.5f, FontStyle.Bold)
        };
        openSettingsBtn.Click += (_, _) => Process.Start(new ProcessStartInfo("control.exe", "main.cpl,,1") { UseShellExecute = true });

        var changeCursorBtn = new Button
        {
            Text = "CHANGE CURSOR",
            Location = new Point(300, 224),
            Size = new Size(264, 44),
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.FromArgb(36, 36, 48),
            ForeColor = Color.White,
            Font = new Font("Segoe UI", 9.5f, FontStyle.Bold)
        };
        changeCursorBtn.Click += (_, _) =>
        {
            _successPanel.Visible = false;
            _setupPanel.Visible = true;
            PopulateInstalledPacks();
        };

        var restoreSuccessBtn = new Button
        {
            Text = "RESTORE DEFAULT",
            Location = new Point(24, 282),
            Size = new Size(260, 40),
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.FromArgb(32, 32, 42),
            ForeColor = Color.LightCoral
        };
        restoreSuccessBtn.Click += OnRestoreClick;

        _disableEffectsBtn = new Button
        {
            Text = "DISABLE WHIP EFFECTS",
            Location = new Point(300, 282),
            Size = new Size(264, 40),
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.FromArgb(32, 32, 42),
            ForeColor = Color.Gold,
            Visible = false
        };
        _disableEffectsBtn.Click += (_, _) =>
        {
            CursorRegistryService.StopCompanion();
            _disableEffectsBtn.Enabled = false;
        };

        var successNote = new Label
        {
            Text = "Move your mouse now to use your active Windows cursor! It persists after closing the website or restarting Windows.",
            Location = new Point(24, 344),
            Size = new Size(540, 74),
            ForeColor = Color.LightGreen
        };

        _successPanel.Controls.AddRange(new Control[]
        {
            successHeadline, successSub, _successPreview, _installedNameLbl, _installedDetailLbl,
            openSettingsBtn, changeCursorBtn, restoreSuccessBtn, _disableEffectsBtn, successNote
        });

        Controls.Add(_setupPanel);
        Controls.Add(_successPanel);

        CursorRegistryService.RegisterCustomProtocol();
        PopulateInstalledPacks();
        RefreshPreview(initialFolder);
    }

    private void PopulateInstalledPacks()
    {
        _installedPacksBox.Items.Clear();
        _packs = CursorRegistryService.GetInstalledPacks();
        foreach (var p in _packs)
        {
            _installedPacksBox.Items.Add($"{p.name} ({p.fileCount} files){(p.isActive ? " [ACTIVE]" : "")}");
        }
        if (_installedPacksBox.Items.Count == 0)
        {
            _installedPacksBox.Items.Add("No local packs installed yet — install current folder below");
            _installedPacksBox.SelectedIndex = 0;
        }
    }

    private void RefreshPreview(string folder)
    {
        _folderBox.Text = folder;
        _meta = CursorRegistryService.ReadMetadata(folder);
        var files = Directory.Exists(folder)
            ? Directory.GetFiles(folder, "*.*").Where(f => f.EndsWith(".cur", StringComparison.OrdinalIgnoreCase) || f.EndsWith(".ani", StringComparison.OrdinalIgnoreCase)).ToList()
            : new List<string>();

        _setupNameLbl.Text = _meta.cursorName;
        _setupInfoLbl.Text = $"Detected {files.Count} Windows cursor files covering Normal, Link, Text, Working, Busy, Precision, Help, Move, Resize & Unavailable states.";
        _whipCompanionChk.Visible = _meta.isWhipPack;
        _whipCompanionChk.Checked = _meta.isWhipPack;

        string? preview = files.FirstOrDefault(f => f.Contains("normal", StringComparison.OrdinalIgnoreCase) && f.EndsWith(".cur", StringComparison.OrdinalIgnoreCase))
            ?? files.FirstOrDefault(f => f.EndsWith(".cur", StringComparison.OrdinalIgnoreCase))
            ?? files.FirstOrDefault();
        DrawPreview(_setupPreview, preview);
    }

    private static void DrawPreview(PictureBox box, string? filePath)
    {
        var bmp = new Bitmap(96, 96);
        using (var g = Graphics.FromImage(bmp))
        {
            g.Clear(Color.FromArgb(18, 18, 26));
            using var cellBrush = new SolidBrush(Color.FromArgb(26, 26, 36));
            for (int y = 0; y < 96; y += 12)
                for (int x = 0; x < 96; x += 12)
                    if ((x / 12 + y / 12) % 2 == 0) g.FillRectangle(cellBrush, x, y, 12, 12);

            if (!string.IsNullOrEmpty(filePath) && File.Exists(filePath) && filePath.EndsWith(".cur", StringComparison.OrdinalIgnoreCase))
            {
                try
                {
                    using var cur = new Cursor(filePath);
                    cur.Draw(g, new Rectangle(16, 16, 64, 64));
                }
                catch { /* ignore invalid icon */ }
            }
        }
        box.Image?.Dispose();
        box.Image = bmp;
    }

    private void OnInstallClick(object? sender, EventArgs e)
    {
        var consent = MessageBox.Show(
            $"CURSOR LEGENDS requests your permission to install and activate '{_meta.cursorName}' locally to %LOCALAPPDATA%\\CursorLegends\\Cursors and apply it to Windows.\n\nProceed?",
            "Permission Required — Activate Cursor",
            MessageBoxButtons.YesNo,
            MessageBoxIcon.Question
        );
        if (consent != DialogResult.Yes) return;

        try
        {
            var outcome = CursorRegistryService.InstallCursorPack(_folderBox.Text.Trim(), _meta, _whipCompanionChk.Visible && _whipCompanionChk.Checked);
            DrawPreview(_successPreview, outcome.PreviewFile);
            _installedNameLbl.Text = _meta.cursorName;
            _installedDetailLbl.Text = $"Verified active scheme: {outcome.SchemeTitle}\nApplied {outcome.RoleCount} Windows cursor roles to: {outcome.InstalledDir}";
            _disableEffectsBtn.Visible = outcome.CompanionStarted;
            _disableEffectsBtn.Enabled = outcome.CompanionStarted;
            _setupPanel.Visible = false;
            _successPanel.Visible = true;
            PopulateInstalledPacks();
        }
        catch (Exception ex)
        {
            MessageBox.Show($"Activation Verification Error: {ex.Message}", "CURSOR LEGENDS Error", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    private void OnRestoreClick(object? sender, EventArgs e)
    {
        var consent = MessageBox.Show(
            "Restore your original backed-up default Windows mouse cursors?",
            "Restore Default Cursors",
            MessageBoxButtons.YesNo,
            MessageBoxIcon.Question
        );
        if (consent != DialogResult.Yes) return;

        CursorRegistryService.RestoreOriginalCursors();
        _statusLabel.ForeColor = Color.LightGreen;
        _statusLabel.Text = "Original Windows cursors restored.";
    }

    private void OnUninstallClick(object? sender, EventArgs e)
    {
        var consent = MessageBox.Show(
            "This will stop the Companion overlay, restore your original Windows cursors, and remove all locally installed CURSOR LEGENDS files. Continue?",
            "Uninstall CURSOR LEGENDS",
            MessageBoxButtons.YesNo,
            MessageBoxIcon.Warning
        );
        if (consent != DialogResult.Yes) return;

        CursorRegistryService.UninstallCompletely();
        _statusLabel.ForeColor = Color.LightGreen;
        _statusLabel.Text = "Uninstalled cleanly and restored original Windows cursors.";
    }
}

internal static class Program
{
    [STAThread]
    private static void Main(string[] args)
    {
        if (args.Any(a => a.Equals("--bridge", StringComparison.OrdinalIgnoreCase)))
        {
            ApplicationConfiguration.Initialize();
            DesktopBridgeHost.Run();
            return;
        }
        if (args.Any(a => a.Equals("--restore", StringComparison.OrdinalIgnoreCase)))
        {
            CursorRegistryService.RestoreOriginalCursors();
            return;
        }
        if (args.Any(a => a.Equals("--uninstall", StringComparison.OrdinalIgnoreCase)))
        {
            CursorRegistryService.UninstallCompletely();
            MessageBox.Show("CURSOR LEGENDS cursors uninstalled and Windows defaults restored.", "CURSOR LEGENDS");
            return;
        }

        ApplicationConfiguration.Initialize();
        string defaultFolder = AppContext.BaseDirectory;
        string subCursors = Path.Combine(defaultFolder, "Cursors");
        if (Directory.Exists(subCursors)) defaultFolder = subCursors;

        string? uriArg = args.FirstOrDefault(a => a.StartsWith("cursorlegends://", StringComparison.OrdinalIgnoreCase));
        if (!string.IsNullOrEmpty(uriArg))
        {
            int idx = uriArg.IndexOf("slug=", StringComparison.OrdinalIgnoreCase);
            if (idx >= 0)
            {
                string tail = uriArg.Substring(idx + 5).Split('&')[0];
                string safe = string.Concat(tail.Select(ch => char.IsLetterOrDigit(ch) || ch == '-' ? ch : '-'));
                string packDir = Path.Combine(CursorRegistryService.InstalledCursorsDir, safe);
                if (Directory.Exists(packDir)) defaultFolder = packDir;
            }
        }

        Application.Run(new MainInstallerForm(defaultFolder));
    }
}
