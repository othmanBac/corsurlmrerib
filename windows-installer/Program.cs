using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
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
}

internal static class CursorRegistryService
{
    private const string RegistryCursorsPath = @"Control Panel\Cursors";
    private const string UninstallRegPath = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\CursorLegends";

    public static readonly string AppDataRoot = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "CursorLegends"
    );
    public static readonly string InstalledCursorsDir = Path.Combine(AppDataRoot, "Cursors");
    public static readonly string CompanionInstallPath = Path.Combine(AppDataRoot, "CursorLegendsCompanion.exe");
    public static readonly string BackupFilePath = Path.Combine(AppDataRoot, "original-cursors-backup.json");

    private static readonly string[] ManagedKeys =
    {
        "Arrow",
        "Hand",
        "IBeam",
        "AppStarting",
        "Wait",
        "Crosshair",
        "Help",
        "SizeAll",
        "SizeNS",
        "SizeWE",
        "SizeNWSE",
        "SizeNESW",
        "NWPen",
        "UpArrow",
        "No"
    };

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

    public static int InstallCursorPack(string sourceFolder)
    {
        if (!Directory.Exists(sourceFolder))
            throw new DirectoryNotFoundException($"Cursor folder not found: {sourceFolder}");

        BackupExistingSchemeIfNeeded();
        Directory.CreateDirectory(InstalledCursorsDir);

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
            string dest = Path.Combine(InstalledCursorsDir, fileName);
            File.Copy(src, dest, overwrite: true);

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

        // Copy Companion executable locally if bundled alongside installer
        string localCompanion = Path.Combine(AppContext.BaseDirectory, "CursorLegendsCompanion.exe");
        if (File.Exists(localCompanion))
        {
            File.Copy(localCompanion, CompanionInstallPath, overwrite: true);
        }

        using var key = Registry.CurrentUser.CreateSubKey(RegistryCursorsPath);
        key.SetValue("", "CURSOR LEGENDS Scheme", RegistryValueKind.String);
        key.SetValue("Scheme Source", 1, RegistryValueKind.DWord);
        foreach (var kv in roleMap)
        {
            key.SetValue(kv.Key, kv.Value, RegistryValueKind.ExpandString);
        }

        RegisterUninstallEntry();
        RefreshWindowsCursors();
        return files.Count;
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

        Process.Start(new ProcessStartInfo(exe) { UseShellExecute = true });
        return true;
    }

    public static void UninstallCompletely()
    {
        StopCompanion();
        RestoreOriginalCursors();
        if (Directory.Exists(AppDataRoot))
        {
            try { Directory.Delete(AppDataRoot, recursive: true); } catch { /* ignore locked file */ }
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
        uKey.SetValue("DisplayVersion", "1.0.0");
        uKey.SetValue("InstallLocation", AppDataRoot);
        uKey.SetValue("UninstallString", $"\"{exePath}\" --uninstall");
        uKey.SetValue("NoModify", 1, RegistryValueKind.DWord);
        uKey.SetValue("NoRepair", 1, RegistryValueKind.DWord);
    }

    public static void RefreshWindowsCursors()
    {
        NativeMethods.SystemParametersInfo(
            NativeMethods.SPI_SETCURSORS,
            0,
            IntPtr.Zero,
            NativeMethods.SPIF_UPDATEINIFILE | NativeMethods.SPIF_SENDCHANGE
        );
    }
}

internal sealed class MainInstallerForm : Form
{
    private readonly TextBox _folderBox;
    private readonly Label _statusLabel;

    public MainInstallerForm(string initialFolder)
    {
        Text = "CURSOR LEGENDS — Windows 10 & 11 Installer";
        Size = new Size(580, 420);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(10, 10, 16);
        ForeColor = Color.WhiteSmoke;

        var title = new Label
        {
            Text = "CURSOR LEGENDS — Windows Cursor & Whip Installer",
            Font = new Font("Segoe UI", 13, FontStyle.Bold),
            Location = new Point(24, 20),
            AutoSize = true
        };

        var subtitle = new Label
        {
            Text = "Installs .cur and .ani cursor packs (including the Leather Whip) permanently to %LOCALAPPDATA%\\CursorLegends so they remain active even if the website is closed or deleted.",
            Font = new Font("Segoe UI", 9),
            ForeColor = Color.Silver,
            Location = new Point(24, 52),
            Size = new Size(515, 40)
        };

        var pathLabel = new Label
        {
            Text = "Cursor Pack Folder (.cur / .ani):",
            Location = new Point(24, 106),
            AutoSize = true
        };

        _folderBox = new TextBox
        {
            Text = initialFolder,
            Location = new Point(24, 130),
            Size = new Size(425, 26),
            BackColor = Color.FromArgb(24, 24, 34),
            ForeColor = Color.White
        };

        var browseBtn = new Button
        {
            Text = "Browse...",
            Location = new Point(458, 128),
            Size = new Size(84, 28),
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.FromArgb(36, 36, 48)
        };
        browseBtn.Click += (_, _) =>
        {
            using var dlg = new FolderBrowserDialog { SelectedPath = _folderBox.Text };
            if (dlg.ShowDialog() == DialogResult.OK) _folderBox.Text = dlg.SelectedPath;
        };

        var installBtn = new Button
        {
            Text = "Install & Apply Cursors",
            Location = new Point(24, 176),
            Size = new Size(170, 38),
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.FromArgb(220, 38, 38),
            ForeColor = Color.White,
            Font = new Font("Segoe UI", 9, FontStyle.Bold)
        };
        installBtn.Click += OnInstallClick;

        var restoreBtn = new Button
        {
            Text = "Restore Windows Default",
            Location = new Point(206, 176),
            Size = new Size(168, 38),
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.FromArgb(32, 32, 42)
        };
        restoreBtn.Click += OnRestoreClick;

        var uninstallBtn = new Button
        {
            Text = "Uninstall",
            Location = new Point(386, 176),
            Size = new Size(156, 38),
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.FromArgb(32, 32, 42),
            ForeColor = Color.LightCoral
        };
        uninstallBtn.Click += OnUninstallClick;

        var startCompBtn = new Button
        {
            Text = "Start Animated Whip Companion",
            Location = new Point(24, 230),
            Size = new Size(254, 34),
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.FromArgb(88, 28, 135),
            ForeColor = Color.White
        };
        startCompBtn.Click += (_, _) =>
        {
            if (CursorRegistryService.StartCompanion())
            {
                _statusLabel.ForeColor = Color.LightGreen;
                _statusLabel.Text = "Started CursorLegendsCompanion.exe in System Tray.";
            }
            else
            {
                _statusLabel.ForeColor = Color.Gold;
                _statusLabel.Text = "CursorLegendsCompanion.exe not found in this folder. Build it from /windows-companion.";
            }
        };

        var stopCompBtn = new Button
        {
            Text = "Stop Companion Overlay",
            Location = new Point(288, 230),
            Size = new Size(254, 34),
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.FromArgb(32, 32, 42)
        };
        stopCompBtn.Click += (_, _) =>
        {
            CursorRegistryService.StopCompanion();
            _statusLabel.ForeColor = Color.LightSkyBlue;
            _statusLabel.Text = "Stopped CursorLegendsCompanion overlay processes.";
        };

        _statusLabel = new Label
        {
            Text = "Ready. User permission will be requested before modifying Windows Registry.",
            Location = new Point(24, 284),
            Size = new Size(518, 74),
            ForeColor = Color.LightSkyBlue
        };

        Controls.AddRange(new Control[]
        {
            title, subtitle, pathLabel, _folderBox, browseBtn,
            installBtn, restoreBtn, uninstallBtn,
            startCompBtn, stopCompBtn, _statusLabel
        });
    }

    private void OnInstallClick(object? sender, EventArgs e)
    {
        var consent = MessageBox.Show(
            "CURSOR LEGENDS requests your permission to:\n" +
            "1. Copy .cur / .ani cursor files to %LOCALAPPDATA%\\CursorLegends\\Cursors\n" +
            "2. Back up your current Windows cursor scheme\n" +
            "3. Update HKCU\\Control Panel\\Cursors and apply immediately.\n\nProceed?",
            "Permission Required — CURSOR LEGENDS Installer",
            MessageBoxButtons.YesNo,
            MessageBoxIcon.Question
        );

        if (consent != DialogResult.Yes)
        {
            _statusLabel.Text = "Cancelled by user. No system settings were changed.";
            return;
        }

        try
        {
            int count = CursorRegistryService.InstallCursorPack(_folderBox.Text.Trim());
            _statusLabel.ForeColor = Color.LightGreen;
            _statusLabel.Text = $"Installed {count} cursor files permanently to {CursorRegistryService.InstalledCursorsDir} and applied system-wide.";
        }
        catch (Exception ex)
        {
            _statusLabel.ForeColor = Color.IndianRed;
            _statusLabel.Text = $"Error: {ex.Message}";
        }
    }

    private void OnRestoreClick(object? sender, EventArgs e)
    {
        var consent = MessageBox.Show(
            "Restore your original backed-up Windows mouse cursors?",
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

        Application.Run(new MainInstallerForm(defaultFolder));
    }
}
