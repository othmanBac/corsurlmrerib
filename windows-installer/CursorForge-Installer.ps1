<#
.SYNOPSIS
    CURSOR LEGENDS — Windows 10 & 11 Local Cursor Installer
.DESCRIPTION
    Installs downloaded .cur and .ani cursor files (including the Realistic Leather Whip)
    permanently to %LOCALAPPDATA%\CursorLegends\Cursors, backs up your existing Windows cursor
    scheme, requests explicit permission before modifying HKCU\Control Panel\Cursors, and
    refreshes Windows cursors immediately via SystemParametersInfo.
    Supports -Restore and -Uninstall modes.
#>
param(
    [string]$CursorFolder = $PSScriptRoot,
    [switch]$Restore,
    [switch]$Uninstall
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Windows.Forms

Add-Type @"
using System;
using System.Runtime.InteropServices;
public class WinCursorNative {
    [DllImport("user32.dll", SetLastError = true)]
    public static extern bool SystemParametersInfo(uint uiAction, uint uiParam, IntPtr pvParam, uint fWinIni);
    public static void Refresh() {
        SystemParametersInfo(0x0057, 0, IntPtr.Zero, 3);
    }
}
"@

$AppDataRoot = Join-Path $env:LOCALAPPDATA "CursorLegends"
$InstallDir  = Join-Path $AppDataRoot "Cursors"
$BackupPath  = Join-Path $AppDataRoot "original-cursors-backup.json"
$RegPath     = "HKCU:\Control Panel\Cursors"

$ManagedKeys = @(
    "Arrow", "Hand", "IBeam", "AppStarting", "Wait", "Crosshair",
    "Help", "SizeAll", "SizeNS", "SizeWE", "SizeNWSE", "SizeNESW",
    "NWPen", "UpArrow", "No"
)

function Backup-ExistingCursors {
    if (-not (Test-Path $AppDataRoot)) { New-Item -ItemType Directory -Path $AppDataRoot | Out-Null }
    if (Test-Path $BackupPath) { return }

    $regItem = Get-Item -Path $RegPath
    $snapshot = @{}
    foreach ($k in $ManagedKeys) {
        $snapshot[$k] = $regItem.GetValue($k, "", [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
    }
    $snapshot["SchemeName"] = $regItem.GetValue("", "Windows Default")
    $snapshot | ConvertTo-Json | Set-Content -Path $BackupPath -Encoding UTF8
}

function Restore-OriginalCursors {
    if (Test-Path $BackupPath) {
        $snap = Get-Content -Path $BackupPath -Raw | ConvertFrom-Json
        Set-ItemProperty -Path $RegPath -Name "(Default)" -Value ($snap.SchemeName ?? "Windows Default")
        foreach ($k in $ManagedKeys) {
            $val = $snap.$k
            if ([string]::IsNullOrEmpty($val)) {
                Remove-ItemProperty -Path $RegPath -Name $k -ErrorAction SilentlyContinue
            } else {
                [Microsoft.Win32.Registry]::SetValue("HKEY_CURRENT_USER\Control Panel\Cursors", $k, $val, [Microsoft.Win32.RegistryValueKind]::ExpandString)
            }
        }
    } else {
        Set-ItemProperty -Path $RegPath -Name "(Default)" -Value "Windows Default"
        [Microsoft.Win32.Registry]::SetValue("HKEY_CURRENT_USER\Control Panel\Cursors", "Arrow", "%SystemRoot%\cursors\aero_arrow.cur", [Microsoft.Win32.RegistryValueKind]::ExpandString)
        [Microsoft.Win32.Registry]::SetValue("HKEY_CURRENT_USER\Control Panel\Cursors", "Hand", "%SystemRoot%\cursors\aero_link.cur", [Microsoft.Win32.RegistryValueKind]::ExpandString)
        [Microsoft.Win32.Registry]::SetValue("HKEY_CURRENT_USER\Control Panel\Cursors", "Wait", "%SystemRoot%\cursors\aero_busy.ani", [Microsoft.Win32.RegistryValueKind]::ExpandString)
        [Microsoft.Win32.Registry]::SetValue("HKEY_CURRENT_USER\Control Panel\Cursors", "AppStarting", "%SystemRoot%\cursors\aero_working.ani", [Microsoft.Win32.RegistryValueKind]::ExpandString)
        [Microsoft.Win32.Registry]::SetValue("HKEY_CURRENT_USER\Control Panel\Cursors", "Help", "%SystemRoot%\cursors\aero_helpsel.cur", [Microsoft.Win32.RegistryValueKind]::ExpandString)
        [Microsoft.Win32.Registry]::SetValue("HKEY_CURRENT_USER\Control Panel\Cursors", "SizeAll", "%SystemRoot%\cursors\aero_move.cur", [Microsoft.Win32.RegistryValueKind]::ExpandString)
        [Microsoft.Win32.Registry]::SetValue("HKEY_CURRENT_USER\Control Panel\Cursors", "SizeNS", "%SystemRoot%\cursors\aero_ns.cur", [Microsoft.Win32.RegistryValueKind]::ExpandString)
        [Microsoft.Win32.Registry]::SetValue("HKEY_CURRENT_USER\Control Panel\Cursors", "SizeWE", "%SystemRoot%\cursors\aero_ew.cur", [Microsoft.Win32.RegistryValueKind]::ExpandString)
        [Microsoft.Win32.Registry]::SetValue("HKEY_CURRENT_USER\Control Panel\Cursors", "SizeNWSE", "%SystemRoot%\cursors\aero_nwse.cur", [Microsoft.Win32.RegistryValueKind]::ExpandString)
        [Microsoft.Win32.Registry]::SetValue("HKEY_CURRENT_USER\Control Panel\Cursors", "SizeNESW", "%SystemRoot%\cursors\aero_nesw.cur", [Microsoft.Win32.RegistryValueKind]::ExpandString)
        [Microsoft.Win32.Registry]::SetValue("HKEY_CURRENT_USER\Control Panel\Cursors", "UpArrow", "%SystemRoot%\cursors\aero_up.cur", [Microsoft.Win32.RegistryValueKind]::ExpandString)
        [Microsoft.Win32.Registry]::SetValue("HKEY_CURRENT_USER\Control Panel\Cursors", "No", "%SystemRoot%\cursors\aero_unavail.cur", [Microsoft.Win32.RegistryValueKind]::ExpandString)
        [Microsoft.Win32.Registry]::SetValue("HKEY_CURRENT_USER\Control Panel\Cursors", "NWPen", "%SystemRoot%\cursors\aero_pen.cur", [Microsoft.Win32.RegistryValueKind]::ExpandString)
        Remove-ItemProperty -Path $RegPath -Name "IBeam" -ErrorAction SilentlyContinue
        Remove-ItemProperty -Path $RegPath -Name "Crosshair" -ErrorAction SilentlyContinue
    }
    [WinCursorNative]::Refresh()
}

if ($Restore) {
    $ans = [System.Windows.Forms.MessageBox]::Show("Restore your backed-up default Windows mouse cursors?", "CURSOR LEGENDS Restore", [System.Windows.Forms.MessageBoxButtons]::YesNo, [System.Windows.Forms.MessageBoxIcon]::Question)
    if ($ans -eq [System.Windows.Forms.DialogResult]::Yes) {
        Restore-OriginalCursors
        [System.Windows.Forms.MessageBox]::Show("Default Windows cursors restored.", "CURSOR LEGENDS")
    }
    exit 0
}

if ($Uninstall) {
    $ans = [System.Windows.Forms.MessageBox]::Show("Restore default Windows cursors and remove all local CURSOR LEGENDS files?", "CURSOR LEGENDS Uninstall", [System.Windows.Forms.MessageBoxButtons]::YesNo, [System.Windows.Forms.MessageBoxIcon]::Warning)
    if ($ans -eq [System.Windows.Forms.DialogResult]::Yes) {
        Get-Process -Name "CursorLegendsCompanion" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
        Restore-OriginalCursors
        if (Test-Path $AppDataRoot) { Remove-Item -Path $AppDataRoot -Recurse -Force -ErrorAction SilentlyContinue }
        [System.Windows.Forms.MessageBox]::Show("CURSOR LEGENDS cursors removed and defaults restored.", "CURSOR LEGENDS")
    }
    exit 0
}

$Files = @(Get-ChildItem -Path $CursorFolder -File | Where-Object { $_.Extension -in ".cur", ".ani" })
if ($Files.Count -eq 0) {
    $sub = Join-Path $CursorFolder "Cursors"
    if (Test-Path $sub) {
        $Files = @(Get-ChildItem -Path $sub -File | Where-Object { $_.Extension -in ".cur", ".ani" })
    }
}

if ($Files.Count -eq 0) {
    [System.Windows.Forms.MessageBox]::Show("No .cur or .ani cursor files were found in: $CursorFolder`nRun this script inside your extracted CURSOR LEGENDS pack folder.", "CURSOR LEGENDS Installer", [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Error)
    exit 1
}

$PreviewNames = ($Files | Select-Object -ExpandProperty Name) -join "`n"
$Consent = [System.Windows.Forms.MessageBox]::Show(
    "CURSOR LEGENDS requests permission to install $($Files.Count) cursor file(s) across all Windows cursor roles locally to:`n$InstallDir`n`nFiles:`n$PreviewNames`n`nYour existing cursors will be backed up automatically. Apply to Windows now?",
    "CURSOR LEGENDS Installer — Permission Required",
    [System.Windows.Forms.MessageBoxButtons]::YesNo,
    [System.Windows.Forms.MessageBoxIcon]::Question
)

if ($Consent -ne [System.Windows.Forms.DialogResult]::Yes) {
    Write-Host "Cancelled by user. No changes applied."
    exit 0
}

Backup-ExistingCursors
if (-not (Test-Path $InstallDir)) { New-Item -ItemType Directory -Path $InstallDir | Out-Null }

$RoleMap = @{}
$FallbackNormal = $null

foreach ($f in $Files) {
    $dest = Join-Path $InstallDir $f.Name
    Copy-Item -Path $f.FullName -Destination $dest -Force
    $n = $f.Name.ToLowerInvariant()
    if     ($n -match "pointer|hand" -and -not $RoleMap.ContainsKey("Hand"))        { $RoleMap["Hand"] = $dest }
    elseif ($n -match "text|ibeam" -and -not $RoleMap.ContainsKey("IBeam"))        { $RoleMap["IBeam"] = $dest }
    elseif ($n -match "working|appstarting" -and -not $RoleMap.ContainsKey("AppStarting")) { $RoleMap["AppStarting"] = $dest }
    elseif ($n -match "loading|wait" -and -not $RoleMap.ContainsKey("Wait"))      { $RoleMap["Wait"] = $dest }
    elseif ($n -match "precision|cross" -and -not $RoleMap.ContainsKey("Crosshair")) { $RoleMap["Crosshair"] = $dest }
    elseif ($n -match "help" -and -not $RoleMap.ContainsKey("Help"))              { $RoleMap["Help"] = $dest }
    elseif ($n -match "move" -and -not $RoleMap.ContainsKey("SizeAll"))           { $RoleMap["SizeAll"] = $dest }
    elseif ($n -match "vert|sizens" -and -not $RoleMap.ContainsKey("SizeNS"))     { $RoleMap["SizeNS"] = $dest }
    elseif ($n -match "horz|sizewe" -and -not $RoleMap.ContainsKey("SizeWE"))     { $RoleMap["SizeWE"] = $dest }
    elseif ($n -match "dgn1|nwse" -and -not $RoleMap.ContainsKey("SizeNWSE"))     { $RoleMap["SizeNWSE"] = $dest }
    elseif ($n -match "dgn2|nesw" -and -not $RoleMap.ContainsKey("SizeNESW"))     { $RoleMap["SizeNESW"] = $dest }
    elseif ($n -match "universal|nwpen" -and -not $RoleMap.ContainsKey("NWPen"))  { $RoleMap["NWPen"] = $dest }
    elseif ($n -match "alternate|uparrow" -and -not $RoleMap.ContainsKey("UpArrow")) { $RoleMap["UpArrow"] = $dest }
    elseif ($n -match "unavailable" -and -not $RoleMap.ContainsKey("No"))         { $RoleMap["No"] = $dest }
    elseif ($n -match "normal" -and -not $RoleMap.ContainsKey("Arrow"))           { $RoleMap["Arrow"] = $dest }
    elseif (-not $FallbackNormal)                                                  { $FallbackNormal = $dest }
}

if (-not $RoleMap.ContainsKey("Arrow") -and $FallbackNormal) { $RoleMap["Arrow"] = $FallbackNormal }
if (-not $RoleMap.ContainsKey("AppStarting") -and $RoleMap.ContainsKey("Wait")) { $RoleMap["AppStarting"] = $RoleMap["Wait"] }

Set-ItemProperty -Path $RegPath -Name "(Default)" -Value "CURSOR LEGENDS Scheme"
Set-ItemProperty -Path $RegPath -Name "Scheme Source" -Value 1
foreach ($kv in $RoleMap.GetEnumerator()) {
    [Microsoft.Win32.Registry]::SetValue("HKEY_CURRENT_USER\Control Panel\Cursors", $kv.Key, $kv.Value, [Microsoft.Win32.RegistryValueKind]::ExpandString)
}

[WinCursorNative]::Refresh()

[System.Windows.Forms.MessageBox]::Show(
    "$($RoleMap.Count) cursor roles installed permanently to $InstallDir and applied to Windows!`nThey will remain active even after closing or deleting the website.`n`nTo restore defaults later, run:`nCursorForge-Installer.ps1 -Restore`nor -Uninstall.",
    "CURSOR LEGENDS Installed Successfully",
    [System.Windows.Forms.MessageBoxButtons]::OK,
    [System.Windows.Forms.MessageBoxIcon]::Information
)
