<#
.SYNOPSIS
    CURSOR LEGENDS — Windows 10 & 11 Native Cursor Installer, Protocol Handler & Local Bridge
.DESCRIPTION
    Provides genuine Windows 10 & 11 cursor activation:
    - Detects already-installed cursor packs in %LOCALAPPDATA%\CursorLegends\Cursors
    - Installs .cur and .ani cursor files permanently to local storage
    - Registers a complete 15-role Windows Cursor Scheme in HKCU\Control Panel\Cursors & Schemes
    - Refreshes Windows immediately via Win32 SystemParametersInfo(SPI_SETCURSORS)
    - Verifies Registry + Disk + Win32 cursor acceptance before showing "CURSOR ACTIVATED SUCCESSFULLY"
    - Registers cursorlegends:// custom URI protocol and local bridge (127.0.0.1:47821) with explicit user consent
    - Supports -Bridge, -Uri <cursorlegends://...>, -Restore, and -Uninstall flags
#>
param(
    [string]$CursorFolder = $PSScriptRoot,
    [string]$Uri = "",
    [switch]$Bridge,
    [switch]$Restore,
    [switch]$Uninstall
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

Add-Type @"
using System;
using System.Runtime.InteropServices;
public class WinCursorNative {
    [DllImport("user32.dll", SetLastError = true)]
    public static extern bool SystemParametersInfo(uint uiAction, uint uiParam, IntPtr pvParam, uint fWinIni);

    [DllImport("user32.dll")]
    public static extern IntPtr GetCursor();

    public static int LastError = 0;

    public static bool Refresh() {
        bool ok = SystemParametersInfo(0x0057, 0, IntPtr.Zero, 3);
        LastError = Marshal.GetLastWin32Error();
        return ok;
    }

    public static bool HasActiveHandle() {
        return GetCursor() != IntPtr.Zero;
    }
}
"@

$AppDataRoot     = Join-Path $env:LOCALAPPDATA "CursorLegends"
$InstallBaseDir  = Join-Path $AppDataRoot "Cursors"
$InstalledScript = Join-Path $AppDataRoot "CursorForge-Installer.ps1"
$BackupPath      = Join-Path $AppDataRoot "original-cursors-backup.json"
$RegPath         = "HKCU:\Control Panel\Cursors"
$SchemesRegPath  = "HKCU:\Control Panel\Cursors\Schemes"
$BridgePort      = 47821

$ManagedKeys = @(
    "Arrow", "Hand", "IBeam", "AppStarting", "Wait", "Crosshair",
    "Help", "SizeAll", "SizeNS", "SizeWE", "SizeNWSE", "SizeNESW",
    "NWPen", "UpArrow", "No"
)

function Test-CursorBinaryHeader {
    param([string]$FilePath)
    if (-not (Test-Path $FilePath)) { return $false }
    $bytes = [System.IO.File]::ReadAllBytes($FilePath)
    if ($bytes.Length -lt 64) { return $false }
    $ext = [System.IO.Path]::GetExtension($FilePath).ToLowerInvariant()
    if ($ext -eq ".cur") {
        return ($bytes[0] -eq 0 -and $bytes[1] -eq 0 -and $bytes[2] -eq 2 -and $bytes[3] -eq 0)
    }
    if ($ext -eq ".ani") {
        $riff = [System.Text.Encoding]::ASCII.GetString($bytes, 0, 4)
        $acon = [System.Text.Encoding]::ASCII.GetString($bytes, 8, 4)
        return ($riff -eq "RIFF" -and $acon -eq "ACON")
    }
    return $false
}

function Register-ProtocolAndRuntimeCopy {
    if (-not (Test-Path $AppDataRoot)) { New-Item -ItemType Directory -Path $AppDataRoot -Force | Out-Null }
    $currentScript = $PSCommandPath
    if ($currentScript -and (Test-Path $currentScript) -and ($currentScript -ne $InstalledScript)) {
        Copy-Item -Path $currentScript -Destination $InstalledScript -Force
    }

    $exePath = Join-Path $AppDataRoot "CursorLegendsInstaller.exe"
    $cmd = if (Test-Path $exePath) {
        "`"$exePath`" `"%1`""
    } else {
        "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$InstalledScript`" -Uri `"%1`""
    }

    $protoKey = "HKCU:\Software\Classes\cursorlegends"
    New-Item -Path $protoKey -Force | Out-Null
    Set-ItemProperty -Path $protoKey -Name "(Default)" -Value "URL:CURSOR LEGENDS Activation Protocol"
    Set-ItemProperty -Path $protoKey -Name "URL Protocol" -Value ""
    New-Item -Path "$protoKey\shell\open\command" -Force | Out-Null
    Set-ItemProperty -Path "$protoKey\shell\open\command" -Name "(Default)" -Value $cmd
}

function Resolve-CursorFolder {
    param([string]$StartPath)
    if ([string]::IsNullOrWhiteSpace($StartPath)) { return $InstallBaseDir }
    $direct = @(Get-ChildItem -Path $StartPath -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -in ".cur", ".ani" })
    if ($direct.Count -gt 0) { return $StartPath }
    $sub = Join-Path $StartPath "Cursors"
    if (Test-Path $sub) {
        $subFiles = @(Get-ChildItem -Path $sub -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -in ".cur", ".ani" })
        if ($subFiles.Count -gt 0) { return $sub }
    }
    return $StartPath
}

function Read-SchemeMetadata {
    param([string]$Folder)
    $metaPath = Join-Path $Folder "scheme-meta.json"
    if (-not (Test-Path $metaPath)) {
        $parentMeta = Join-Path (Split-Path $Folder -Parent) "scheme-meta.json"
        if (Test-Path $parentMeta) { $metaPath = $parentMeta }
    }
    $meta = [PSCustomObject]@{
        schemeSlug   = (Split-Path $Folder -Leaf)
        cursorName   = "CURSOR LEGENDS Pack"
        isWhipPack   = $false
        primaryFile  = ""
    }
    if (Test-Path $metaPath) {
        try {
            $parsed = Get-Content -Path $metaPath -Raw | ConvertFrom-Json
            if ($parsed.schemeSlug)  { $meta.schemeSlug  = [string]$parsed.schemeSlug }
            if ($parsed.cursorName)  { $meta.cursorName  = [string]$parsed.cursorName }
            if ($null -ne $parsed.isWhipPack) { $meta.isWhipPack = [bool]$parsed.isWhipPack }
            if ($parsed.primaryFile) { $meta.primaryFile = [string]$parsed.primaryFile }
        } catch { }
    }
    return $meta
}

function Get-InstalledCursorPacks {
    if (-not (Test-Path $InstallBaseDir)) { return @() }
    $regItem = Get-Item -Path $RegPath -ErrorAction SilentlyContinue
    $activeArrow = if ($regItem) { [string]$regItem.GetValue("Arrow", "") } else { "" }
    $packs = @()
    foreach ($dir in Get-ChildItem -Path $InstallBaseDir -Directory -ErrorAction SilentlyContinue) {
        $files = @(Get-ChildItem -Path $dir.FullName -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -in ".cur", ".ani" })
        if ($files.Count -eq 0) { continue }
        $m = Read-SchemeMetadata -Folder $dir.FullName
        $isActive = ($activeArrow -like "$($dir.FullName)*")
        $packs += [PSCustomObject]@{
            slug      = $dir.Name
            name      = $m.cursorName
            fileCount = $files.Count
            hasWhip   = [bool]$m.isWhipPack
            isActive  = $isActive
            folder    = $dir.FullName
        }
    }
    return $packs
}

function Backup-ExistingCursors {
    if (-not (Test-Path $AppDataRoot)) { New-Item -ItemType Directory -Path $AppDataRoot -Force | Out-Null }
    if (Test-Path $BackupPath) { return }

    $regItem = Get-Item -Path $RegPath -ErrorAction SilentlyContinue
    $snapshot = @{}
    foreach ($k in $ManagedKeys) {
        $val = ""
        if ($null -ne $regItem) {
            $val = $regItem.GetValue($k, "", [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
        }
        $snapshot[$k] = $val
    }
    $snapshot["SchemeName"] = if ($null -ne $regItem) { $regItem.GetValue("", "Windows Default") } else { "Windows Default" }
    $snapshot | ConvertTo-Json | Set-Content -Path $BackupPath -Encoding UTF8
}

function Restore-OriginalCursors {
    if (Test-Path $BackupPath) {
        $snap = Get-Content -Path $BackupPath -Raw | ConvertFrom-Json
        $schemeVal = if ($snap.SchemeName) { [string]$snap.SchemeName } else { "Windows Default" }
        Set-ItemProperty -Path $RegPath -Name "(Default)" -Value $schemeVal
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
    [void][WinCursorNative]::Refresh()
}

function Verify-WindowsActivation {
    param(
        [string]$ExpectedSchemeTitle = "",
        [string]$ExpectedSlug = "",
        [bool]$Win32Ok = $true
    )

    $regItem = Get-Item -Path $RegPath -ErrorAction SilentlyContinue
    if ($null -eq $regItem) {
        return [PSCustomObject]@{
            verified      = $false
            activeScheme  = ""
            activeArrow   = ""
            failureReason = "Windows cursor registry key HKCU\Control Panel\Cursors could not be opened."
            fixHint       = "Run Windows Mouse Settings (main.cpl) or retry installation under your standard Windows user account."
        }
    }

    $currentScheme = [string]$regItem.GetValue("", "")
    $arrowPathRaw  = [string]$regItem.GetValue("Arrow", "")
    $arrowPath     = [System.Environment]::ExpandEnvironmentVariables($arrowPathRaw)

    if (-not $Win32Ok) {
        return [PSCustomObject]@{
            verified      = $false
            activeScheme  = $currentScheme
            activeArrow   = $arrowPath
            failureReason = "Win32 SystemParametersInfo(SPI_SETCURSORS) returned failure (error $([WinCursorNative]::LastError))."
            fixHint       = "Open Windows Mouse Properties (main.cpl), select '$currentScheme', and click Apply."
        }
    }

    if ($ExpectedSchemeTitle -and ($currentScheme -ne $ExpectedSchemeTitle)) {
        return [PSCustomObject]@{
            verified      = $false
            activeScheme  = $currentScheme
            activeArrow   = $arrowPath
            failureReason = "Windows Registry active scheme is '$currentScheme' instead of '$ExpectedSchemeTitle'."
            fixHint       = "Retry installing the cursor pack or select '$ExpectedSchemeTitle' inside Mouse Properties (main.cpl)."
        }
    }

    if ([string]::IsNullOrWhiteSpace($arrowPath) -or -not (Test-CursorBinaryHeader -FilePath $arrowPath)) {
        return [PSCustomObject]@{
            verified      = $false
            activeScheme  = $currentScheme
            activeArrow   = $arrowPath
            failureReason = "Active Windows Arrow cursor file is missing or invalid: $arrowPath"
            fixHint       = "Re-download and re-install the cursor pack so all .cur/.ani files copy to %LOCALAPPDATA%\CursorLegends\Cursors."
        }
    }

    if ($ExpectedSlug) {
        $safeSlug = ($ExpectedSlug -replace '[^a-zA-Z0-9_-]', '-')
        $expectedFolder = Join-Path $InstallBaseDir $safeSlug
        if (-not $arrowPath.StartsWith($expectedFolder, [System.StringComparison]::OrdinalIgnoreCase)) {
            return [PSCustomObject]@{
                verified      = $false
                activeScheme  = $currentScheme
                activeArrow   = $arrowPath
                failureReason = "Windows Arrow cursor is currently set to '$arrowPath', not pack '$safeSlug'."
                fixHint       = "Click INSTALL CURSOR / USE THIS CURSOR to install and apply '$safeSlug'."
            }
        }
    }

    $schemesItem = Get-Item -Path $SchemesRegPath -ErrorAction SilentlyContinue
    if ($currentScheme -like "*(CURSOR LEGENDS)" -and ($null -eq $schemesItem -or -not $schemesItem.GetValue($currentScheme, $null))) {
        return [PSCustomObject]@{
            verified      = $false
            activeScheme  = $currentScheme
            activeArrow   = $arrowPath
            failureReason = "Cursor scheme '$currentScheme' was not recorded in Control Panel\Cursors\Schemes."
            fixHint       = "Run INSTALL CURSOR again to register the complete Windows scheme."
        }
    }

    return [PSCustomObject]@{
        verified      = $true
        activeScheme  = $currentScheme
        activeArrow   = $arrowPath
        failureReason = ""
        fixHint       = ""
    }
}

function Render-CursorPreviewToBox {
    param([System.Windows.Forms.PictureBox]$Box, [string]$FilePath)
    $bmp = New-Object System.Drawing.Bitmap(96, 96)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.Clear([System.Drawing.Color]::FromArgb(18, 18, 26))
    for ($y = 0; $y -lt 96; $y += 12) {
        for ($x = 0; $x -lt 96; $x += 12) {
            if ((($x / 12) + ($y / 12)) % 2 -eq 0) {
                $brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(26, 26, 36))
                $g.FillRectangle($brush, $x, $y, 12, 12)
                $brush.Dispose()
            }
        }
    }
    $drawn = $false
    if ($FilePath -and (Test-Path $FilePath) -and $FilePath.ToLowerInvariant().EndsWith(".cur")) {
        try {
            $cur = New-Object System.Windows.Forms.Cursor($FilePath)
            $cur.Draw($g, (New-Object System.Drawing.Rectangle(16, 16, 64, 64)))
            $cur.Dispose()
            $drawn = $true
        } catch { }
    }
    if (-not $drawn) {
        $font = New-Object System.Drawing.Font("Segoe UI", 10, [System.Drawing.FontStyle]::Bold)
        $sf = New-Object System.Drawing.StringFormat
        $sf.Alignment = [System.Drawing.StringAlignment]::Center
        $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
        $g.DrawString(".ANI", $font, [System.Drawing.Brushes]::SkyBlue, (New-Object System.Drawing.RectangleF(0, 0, 96, 96)), $sf)
        $font.Dispose()
        $sf.Dispose()
    }
    $g.Dispose()
    if ($Box.Image) { $Box.Image.Dispose() }
    $Box.Image = $bmp
}

function Apply-CursorFolderToWindows {
    param([string]$SourceDir, [object]$Meta, [bool]$ActivateWhipCompanion)

    $files = @(Get-ChildItem -Path $SourceDir -File | Where-Object { $_.Extension -in ".cur", ".ani" })
    if ($files.Count -eq 0) {
        throw "No .cur or .ani cursor files were found in $SourceDir"
    }

    Register-ProtocolAndRuntimeCopy
    Backup-ExistingCursors

    $safeSlug = ($Meta.schemeSlug -replace '[^a-zA-Z0-9_-]', '-')
    if ([string]::IsNullOrWhiteSpace($safeSlug)) { $safeSlug = "active-pack" }
    $targetDir = Join-Path $InstallBaseDir $safeSlug
    if (-not (Test-Path $targetDir)) { New-Item -ItemType Directory -Path $targetDir -Force | Out-Null }

    $metaCopy = @{
        schemeSlug  = $safeSlug
        cursorName  = $Meta.cursorName
        isWhipPack  = [bool]$Meta.isWhipPack
    }
    $metaCopy | ConvertTo-Json | Set-Content -Path (Join-Path $targetDir "scheme-meta.json") -Encoding UTF8

    $roleMap = @{}
    $fallbackNormal = $null

    foreach ($f in $files) {
        $dest = Join-Path $targetDir $f.Name
        if ($f.FullName -ne $dest) {
            Copy-Item -Path $f.FullName -Destination $dest -Force
        }
        $n = $f.Name.ToLowerInvariant()
        if     ($n -match "pointer|hand" -and -not $roleMap.ContainsKey("Hand"))              { $roleMap["Hand"] = $dest }
        elseif ($n -match "text|ibeam" -and -not $roleMap.ContainsKey("IBeam"))              { $roleMap["IBeam"] = $dest }
        elseif ($n -match "working|appstarting" -and -not $roleMap.ContainsKey("AppStarting")) { $roleMap["AppStarting"] = $dest }
        elseif ($n -match "loading|wait" -and -not $roleMap.ContainsKey("Wait"))            { $roleMap["Wait"] = $dest }
        elseif ($n -match "precision|cross" -and -not $roleMap.ContainsKey("Crosshair"))     { $roleMap["Crosshair"] = $dest }
        elseif ($n -match "help" -and -not $roleMap.ContainsKey("Help"))                    { $roleMap["Help"] = $dest }
        elseif ($n -match "move" -and -not $roleMap.ContainsKey("SizeAll"))                 { $roleMap["SizeAll"] = $dest }
        elseif ($n -match "vert|sizens" -and -not $roleMap.ContainsKey("SizeNS"))           { $roleMap["SizeNS"] = $dest }
        elseif ($n -match "horz|sizewe" -and -not $roleMap.ContainsKey("SizeWE"))           { $roleMap["SizeWE"] = $dest }
        elseif ($n -match "dgn1|nwse" -and -not $roleMap.ContainsKey("SizeNWSE"))           { $roleMap["SizeNWSE"] = $dest }
        elseif ($n -match "dgn2|nesw" -and -not $roleMap.ContainsKey("SizeNESW"))           { $roleMap["SizeNESW"] = $dest }
        elseif ($n -match "universal|nwpen" -and -not $roleMap.ContainsKey("NWPen"))        { $roleMap["NWPen"] = $dest }
        elseif ($n -match "alternate|uparrow" -and -not $roleMap.ContainsKey("UpArrow"))    { $roleMap["UpArrow"] = $dest }
        elseif ($n -match "unavailable" -and -not $roleMap.ContainsKey("No"))               { $roleMap["No"] = $dest }
        elseif ($n -match "normal" -and -not $roleMap.ContainsKey("Arrow"))                 { $roleMap["Arrow"] = $dest }
        elseif (-not $fallbackNormal)                                                       { $fallbackNormal = $dest }
    }

    if (-not $roleMap.ContainsKey("Arrow") -and $fallbackNormal) { $roleMap["Arrow"] = $fallbackNormal }
    if (-not $roleMap.ContainsKey("AppStarting") -and $roleMap.ContainsKey("Wait")) { $roleMap["AppStarting"] = $roleMap["Wait"] }

    $schemeTitle = "$($Meta.cursorName) (CURSOR LEGENDS)"
    Set-ItemProperty -Path $RegPath -Name "(Default)" -Value $schemeTitle
    Set-ItemProperty -Path $RegPath -Name "Scheme Source" -Value 1
    foreach ($kv in $roleMap.GetEnumerator()) {
        [Microsoft.Win32.Registry]::SetValue("HKEY_CURRENT_USER\Control Panel\Cursors", $kv.Key, $kv.Value, [Microsoft.Win32.RegistryValueKind]::ExpandString)
    }

    if (-not (Test-Path $SchemesRegPath)) { New-Item -Path $SchemesRegPath -Force | Out-Null }
    $schemeOrder = @("Arrow", "Help", "AppStarting", "Wait", "Crosshair", "IBeam", "NWPen", "No", "SizeNS", "SizeWE", "SizeNWSE", "SizeNESW", "SizeAll", "UpArrow", "Hand")
    $schemeCsv = ($schemeOrder | ForEach-Object { if ($roleMap.ContainsKey($_)) { $roleMap[$_] } else { "" } }) -join ","
    [Microsoft.Win32.Registry]::SetValue("HKEY_CURRENT_USER\Control Panel\Cursors\Schemes", $schemeTitle, $schemeCsv, [Microsoft.Win32.RegistryValueKind]::ExpandString)

    $win32Ok = [WinCursorNative]::Refresh()
    $verify  = Verify-WindowsActivation -ExpectedSchemeTitle $schemeTitle -ExpectedSlug $safeSlug -Win32Ok $win32Ok
    if (-not $verify.verified) {
        throw "$($verify.failureReason) Fix: $($verify.fixHint)"
    }

    $companionStarted = $false
    if ($ActivateWhipCompanion) {
        $compCandidates = @(
            (Join-Path $PSScriptRoot "CursorLegendsCompanion.exe"),
            (Join-Path $AppDataRoot "CursorLegendsCompanion.exe")
        )
        foreach ($exe in $compCandidates) {
            if (Test-Path $exe) {
                $destExe = Join-Path $AppDataRoot "CursorLegendsCompanion.exe"
                if ($exe -ne $destExe) { Copy-Item -Path $exe -Destination $destExe -Force }
                Start-Process -FilePath $destExe -ArgumentList "--minimized"
                $companionStarted = $true
                break
            }
        }
    }

    return [PSCustomObject]@{
        RoleCount        = $roleMap.Count
        TargetDir        = $targetDir
        SchemeTitle      = $schemeTitle
        PreviewPath      = if ($roleMap.ContainsKey("Arrow")) { $roleMap["Arrow"] } else { $files[0].FullName }
        CompanionStarted = $companionStarted
        Verified         = $verify.verified
    }
}

function Write-HttpJsonResponse {
    param(
        [System.Net.HttpListenerResponse]$Response,
        [int]$StatusCode,
        [object]$Payload
    )
    $json = $Payload | ConvertTo-Json -Depth 6
    $buf  = [System.Text.Encoding]::UTF8.GetBytes($json)
    $Response.StatusCode = $StatusCode
    $Response.Headers["Access-Control-Allow-Origin"] = "*"
    $Response.Headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    $Response.Headers["Access-Control-Allow-Headers"] = "Content-Type"
    $Response.Headers["Access-Control-Allow-Private-Network"] = "true"
    $Response.ContentType = "application/json; charset=utf-8"
    $Response.ContentLength64 = $buf.Length
    $Response.OutputStream.Write($buf, 0, $buf.Length)
    $Response.OutputStream.Close()
}

function Start-DesktopBridgeListener {
    Register-ProtocolAndRuntimeCopy
    $listener = New-Object System.Net.HttpListener
    $listener.Prefixes.Add("http://127.0.0.1:$BridgePort/")
    $listener.Start()

    $trayMenu = New-Object System.Windows.Forms.ContextMenuStrip
    [void]$trayMenu.Items.Add("Open CURSOR LEGENDS Installer", $null, {
        Start-Process "powershell.exe" -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$InstalledScript`""
    })
    [void]$trayMenu.Items.Add("Restore Default Windows Cursors", $null, {
        Start-Process "powershell.exe" -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$InstalledScript`" -Restore"
    })
    [void]$trayMenu.Items.Add("Stop Desktop Bridge", $null, {
        $listener.Stop()
        [System.Windows.Forms.Application]::Exit()
    })

    $tray = New-Object System.Windows.Forms.NotifyIcon
    $tray.Icon = [System.Drawing.SystemIcons]::Application
    $tray.Text = "CURSOR LEGENDS Windows Bridge (127.0.0.1:$BridgePort)"
    $tray.ContextMenuStrip = $trayMenu
    $tray.Visible = $true

    $timer = New-Object System.Windows.Forms.Timer
    $timer.Interval = 50
    $pendingTask = $null

    $timer.Add_Tick({
        if (-not $listener.IsListening) { return }
        if ($null -eq $pendingTask) {
            $pendingTask = $listener.GetContextAsync()
        }
        if ($pendingTask.IsCompleted) {
            $ctx = $pendingTask.GetAwaiter().GetResult()
            $pendingTask = $null
            $req = $ctx.Request
            $res = $ctx.Response

            if ($req.HttpMethod -eq "OPTIONS") {
                Write-HttpJsonResponse -Response $res -StatusCode 200 -Payload @{ ok = $true }
                return
            }

            try {
                $path = $req.Url.AbsolutePath.TrimEnd('/').ToLowerInvariant()
                if ($path -eq "" -or $path -eq "/health") {
                    $v = Verify-WindowsActivation
                    $packs = @(Get-InstalledCursorPacks)
                    Write-HttpJsonResponse -Response $res -StatusCode 200 -Payload @{
                        ok                 = $true
                        app                = "CURSOR LEGENDS Windows Desktop App"
                        version            = "1.5.0"
                        osVersion          = [System.Environment]::OSVersion.VersionString
                        bridgePort         = $BridgePort
                        protocolRegistered = $true
                        activeScheme       = $v.activeScheme
                        activeArrowPath    = $v.activeArrow
                        activeVerified     = $v.verified
                        installedCount     = $packs.Count
                    }
                }
                elseif ($path -eq "/installed-packs") {
                    $packs = @(Get-InstalledCursorPacks)
                    Write-HttpJsonResponse -Response $res -StatusCode 200 -Payload @{
                        ok    = $true
                        packs = $packs
                    }
                }
                elseif ($path -eq "/verify") {
                    $reader = New-Object System.IO.StreamReader($req.InputStream, $req.ContentEncoding)
                    $bodyText = $reader.ReadToEnd()
                    $reqSlug = ""
                    if ($bodyText) {
                        $parsed = $bodyText | ConvertFrom-Json
                        if ($parsed.slug) { $reqSlug = [string]$parsed.slug }
                    }
                    $v = Verify-WindowsActivation -ExpectedSlug $reqSlug
                    Write-HttpJsonResponse -Response $res -StatusCode 200 -Payload @{
                        ok              = $v.verified
                        verified        = $v.verified
                        activeScheme    = $v.activeScheme
                        activeArrowPath = $v.activeArrow
                        osVersion       = [System.Environment]::OSVersion.VersionString
                        error           = $v.failureReason
                        fixHint         = $v.fixHint
                    }
                }
                elseif ($path -eq "/activate" -and $req.HttpMethod -eq "POST") {
                    $reader = New-Object System.IO.StreamReader($req.InputStream, $req.ContentEncoding)
                    $payload = ($reader.ReadToEnd() | ConvertFrom-Json)
                    $safeSlug = ([string]$payload.slug -replace '[^a-zA-Z0-9_-]', '-')
                    $cName = if ($payload.cursorName) { [string]$payload.cursorName } else { $safeSlug }

                    $consent = [System.Windows.Forms.MessageBox]::Show(
                        "CURSOR LEGENDS Website requests your permission to install and activate:`n`n  '$cName'`n`nas your active Windows 10/11 mouse cursor (saved to %LOCALAPPDATA%\CursorLegends\Cursors\$safeSlug). Proceed?",
                        "CURSOR LEGENDS — Permission Required",
                        [System.Windows.Forms.MessageBoxButtons]::YesNo,
                        [System.Windows.Forms.MessageBoxIcon]::Question
                    )
                    if ($consent -ne [System.Windows.Forms.DialogResult]::Yes) {
                        Write-HttpJsonResponse -Response $res -StatusCode 200 -Payload @{
                            ok       = $false
                            verified = $false
                            error    = "User declined permission in the native Windows prompt."
                            fixHint  = "Click USE THIS CURSOR again and select Yes on the Windows permission prompt."
                        }
                        return
                    }

                    $targetPackDir = Join-Path $InstallBaseDir $safeSlug
                    if (-not (Test-Path $targetPackDir)) { New-Item -ItemType Directory -Path $targetPackDir -Force | Out-Null }

                    if ($payload.files) {
                        foreach ($item in $payload.files) {
                            $fn = [System.IO.Path]::GetFileName([string]$item.filename)
                            if ([string]::IsNullOrWhiteSpace($fn)) { continue }
                            $rawBytes = [System.Convert]::FromBase64String([string]$item.base64)
                            [System.IO.File]::WriteAllBytes((Join-Path $targetPackDir $fn), $rawBytes)
                        }
                    }

                    $meta = [PSCustomObject]@{
                        schemeSlug  = $safeSlug
                        cursorName  = $cName
                        isWhipPack  = [bool]$payload.isWhipPack
                        primaryFile = ""
                    }
                    $outcome = Apply-CursorFolderToWindows -SourceDir $targetPackDir -Meta $meta -ActivateWhipCompanion ([bool]$payload.activateWhipCompanion)
                    Write-HttpJsonResponse -Response $res -StatusCode 200 -Payload @{
                        ok               = $true
                        verified         = $outcome.Verified
                        activeScheme     = $outcome.SchemeTitle
                        activeArrowPath  = $outcome.PreviewPath
                        roleCount        = $outcome.RoleCount
                        companionStarted = $outcome.CompanionStarted
                        osVersion        = [System.Environment]::OSVersion.VersionString
                    }
                }
                elseif ($path -eq "/restore" -and $req.HttpMethod -eq "POST") {
                    $consent = [System.Windows.Forms.MessageBox]::Show(
                        "Restore your original backed-up Windows mouse cursors?",
                        "CURSOR LEGENDS — Restore Default",
                        [System.Windows.Forms.MessageBoxButtons]::YesNo,
                        [System.Windows.Forms.MessageBoxIcon]::Question
                    )
                    if ($consent -eq [System.Windows.Forms.DialogResult]::Yes) {
                        Restore-OriginalCursors
                        Write-HttpJsonResponse -Response $res -StatusCode 200 -Payload @{ ok = $true }
                    } else {
                        Write-HttpJsonResponse -Response $res -StatusCode 200 -Payload @{ ok = $false; error = "Cancelled by user." }
                    }
                }
                else {
                    Write-HttpJsonResponse -Response $res -StatusCode 404 -Payload @{ ok = $false; error = "Endpoint not found" }
                }
            } catch {
                Write-HttpJsonResponse -Response $res -StatusCode 500 -Payload @{
                    ok       = $false
                    verified = $false
                    error    = $_.Exception.Message
                    fixHint  = "Run 1-Install-Cursors.bat or check mouse cursor permissions in Windows Settings."
                }
            }
        }
    })
    $timer.Start()
    [System.Windows.Forms.Application]::Run()
    $tray.Dispose()
}

if ($Bridge) {
    Start-DesktopBridgeListener
    exit 0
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
        Remove-Item -Path "HKCU:\Software\Classes\cursorlegends" -Recurse -Force -ErrorAction SilentlyContinue
        if (Test-Path $AppDataRoot) { Remove-Item -Path $AppDataRoot -Recurse -Force -ErrorAction SilentlyContinue }
        [System.Windows.Forms.MessageBox]::Show("CURSOR LEGENDS cursors removed and defaults restored.", "CURSOR LEGENDS")
    }
    exit 0
}

if ($Uri -and $Uri -match "slug=([a-zA-Z0-9_-]+)") {
    $uriSlug = $Matches[1]
    $candidateDir = Join-Path $InstallBaseDir $uriSlug
    if (Test-Path $candidateDir) {
        $CursorFolder = $candidateDir
    }
}

$script:ActiveFolder = Resolve-CursorFolder -StartPath $CursorFolder
$script:ActiveMeta   = Read-SchemeMetadata -Folder $script:ActiveFolder

# Main WinForms Installer UI
$form = New-Object System.Windows.Forms.Form
$form.Text = "CURSOR LEGENDS — Free Windows 10 & 11 Cursor Activator"
$form.Size = New-Object System.Drawing.Size(600, 520)
$form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::FixedDialog
$form.MaximizeBox = $false
$form.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen
$form.BackColor = [System.Drawing.Color]::FromArgb(10, 10, 16)
$form.ForeColor = [System.Drawing.Color]::WhiteSmoke

# --- SETUP VIEW ---
$setupPanel = New-Object System.Windows.Forms.Panel
$setupPanel.Dock = [System.Windows.Forms.DockStyle]::Fill

$headerLbl = New-Object System.Windows.Forms.Label
$headerLbl.Text = "CURSOR LEGENDS — Windows 10 & 11 Cursor Activator"
$headerLbl.Font = New-Object System.Drawing.Font("Segoe UI", 12.5, [System.Drawing.FontStyle]::Bold)
$headerLbl.Location = New-Object System.Drawing.Point(24, 18)
$headerLbl.AutoSize = $true

$previewBox = New-Object System.Windows.Forms.PictureBox
$previewBox.Location = New-Object System.Drawing.Point(24, 58)
$previewBox.Size = New-Object System.Drawing.Size(96, 96)
$previewBox.BorderStyle = [System.Windows.Forms.BorderStyle]::FixedSingle

$cursorTitleLbl = New-Object System.Windows.Forms.Label
$cursorTitleLbl.Font = New-Object System.Drawing.Font("Segoe UI", 12, [System.Drawing.FontStyle]::Bold)
$cursorTitleLbl.ForeColor = [System.Drawing.Color]::White
$cursorTitleLbl.Location = New-Object System.Drawing.Point(136, 60)
$cursorTitleLbl.Size = New-Object System.Drawing.Size(425, 26)

$cursorInfoLbl = New-Object System.Windows.Forms.Label
$cursorInfoLbl.Font = New-Object System.Drawing.Font("Segoe UI", 9)
$cursorInfoLbl.ForeColor = [System.Drawing.Color]::Silver
$cursorInfoLbl.Location = New-Object System.Drawing.Point(136, 90)
$cursorInfoLbl.Size = New-Object System.Drawing.Size(425, 62)

$installedPacksLbl = New-Object System.Windows.Forms.Label
$installedPacksLbl.Text = "Switch Between Locally Installed Cursor Packs:"
$installedPacksLbl.Location = New-Object System.Drawing.Point(24, 168)
$installedPacksLbl.AutoSize = $true

$installedPacksBox = New-Object System.Windows.Forms.ComboBox
$installedPacksBox.Location = New-Object System.Drawing.Point(24, 190)
$installedPacksBox.Size = New-Object System.Drawing.Size(340, 26)
$installedPacksBox.DropDownStyle = [System.Windows.Forms.ComboBoxStyle]::DropDownList
$installedPacksBox.BackColor = [System.Drawing.Color]::FromArgb(24, 24, 34)
$installedPacksBox.ForeColor = [System.Drawing.Color]::White

$startBridgeBtn = New-Object System.Windows.Forms.Button
$startBridgeBtn.Text = "Start Website Bridge"
$startBridgeBtn.Location = New-Object System.Drawing.Point(374, 188)
$startBridgeBtn.Size = New-Object System.Drawing.Size(190, 28)
$startBridgeBtn.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$startBridgeBtn.BackColor = [System.Drawing.Color]::FromArgb(30, 58, 138)
$startBridgeBtn.ForeColor = [System.Drawing.Color]::White

$folderLbl = New-Object System.Windows.Forms.Label
$folderLbl.Text = "Cursor Package Folder (.cur / .ani):"
$folderLbl.Location = New-Object System.Drawing.Point(24, 232)
$folderLbl.AutoSize = $true

$folderBox = New-Object System.Windows.Forms.TextBox
$folderBox.Text = $script:ActiveFolder
$folderBox.Location = New-Object System.Drawing.Point(24, 254)
$folderBox.Size = New-Object System.Drawing.Size(435, 26)
$folderBox.BackColor = [System.Drawing.Color]::FromArgb(24, 24, 34)
$folderBox.ForeColor = [System.Drawing.Color]::White

$browseBtn = New-Object System.Windows.Forms.Button
$browseBtn.Text = "Browse..."
$browseBtn.Location = New-Object System.Drawing.Point(468, 252)
$browseBtn.Size = New-Object System.Drawing.Size(96, 28)
$browseBtn.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$browseBtn.BackColor = [System.Drawing.Color]::FromArgb(34, 34, 46)

$whipCompanionChk = New-Object System.Windows.Forms.CheckBox
$whipCompanionChk.Text = "Activate optional Leather Whip Desktop Companion overlay (if compiled EXE is present)"
$whipCompanionChk.Location = New-Object System.Drawing.Point(24, 294)
$whipCompanionChk.Size = New-Object System.Drawing.Size(540, 24)
$whipCompanionChk.ForeColor = [System.Drawing.Color]::LightSalmon
$whipCompanionChk.Checked = $script:ActiveMeta.isWhipPack
$whipCompanionChk.Visible = $script:ActiveMeta.isWhipPack

$installBtn = New-Object System.Windows.Forms.Button
$installBtn.Text = "INSTALL CURSOR"
$installBtn.Location = New-Object System.Drawing.Point(24, 334)
$installBtn.Size = New-Object System.Drawing.Size(260, 44)
$installBtn.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$installBtn.BackColor = [System.Drawing.Color]::FromArgb(220, 38, 38)
$installBtn.ForeColor = [System.Drawing.Color]::White
$installBtn.Font = New-Object System.Drawing.Font("Segoe UI", 10, [System.Drawing.FontStyle]::Bold)

$restoreSetupBtn = New-Object System.Windows.Forms.Button
$restoreSetupBtn.Text = "RESTORE DEFAULT"
$restoreSetupBtn.Location = New-Object System.Drawing.Point(296, 334)
$restoreSetupBtn.Size = New-Object System.Drawing.Size(166, 44)
$restoreSetupBtn.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$restoreSetupBtn.BackColor = [System.Drawing.Color]::FromArgb(32, 32, 42)

$settingsSetupBtn = New-Object System.Windows.Forms.Button
$settingsSetupBtn.Text = "Mouse Settings"
$settingsSetupBtn.Location = New-Object System.Drawing.Point(470, 334)
$settingsSetupBtn.Size = New-Object System.Drawing.Size(94, 44)
$settingsSetupBtn.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$settingsSetupBtn.BackColor = [System.Drawing.Color]::FromArgb(32, 32, 42)

$setupStatusLbl = New-Object System.Windows.Forms.Label
$setupStatusLbl.Text = "Free & verified Windows install: existing cursors are backed up and Windows acceptance is verified before confirmation."
$setupStatusLbl.Location = New-Object System.Drawing.Point(24, 396)
$setupStatusLbl.Size = New-Object System.Drawing.Size(540, 62)
$setupStatusLbl.ForeColor = [System.Drawing.Color]::LightSkyBlue

$setupPanel.Controls.AddRange(@(
    $headerLbl, $previewBox, $cursorTitleLbl, $cursorInfoLbl,
    $installedPacksLbl, $installedPacksBox, $startBridgeBtn,
    $folderLbl, $folderBox, $browseBtn, $whipCompanionChk,
    $installBtn, $restoreSetupBtn, $settingsSetupBtn, $setupStatusLbl
))

# --- SUCCESS VIEW ---
$successPanel = New-Object System.Windows.Forms.Panel
$successPanel.Dock = [System.Windows.Forms.DockStyle]::Fill
$successPanel.Visible = $false

$successTitleLbl = New-Object System.Windows.Forms.Label
$successTitleLbl.Text = "CURSOR ACTIVATED SUCCESSFULLY"
$successTitleLbl.Font = New-Object System.Drawing.Font("Segoe UI", 14, [System.Drawing.FontStyle]::Bold)
$successTitleLbl.ForeColor = [System.Drawing.Color]::FromArgb(74, 222, 128)
$successTitleLbl.Location = New-Object System.Drawing.Point(24, 22)
$successTitleLbl.AutoSize = $true

$successSubLbl = New-Object System.Windows.Forms.Label
$successSubLbl.Text = "CURSOR SUCCESSFULLY INSTALLED! Verified active in Windows Registry and Win32 Cursor API."
$successSubLbl.Font = New-Object System.Drawing.Font("Segoe UI", 9)
$successSubLbl.ForeColor = [System.Drawing.Color]::LightGreen
$successSubLbl.Location = New-Object System.Drawing.Point(24, 50)
$successSubLbl.AutoSize = $true

$successPreviewBox = New-Object System.Windows.Forms.PictureBox
$successPreviewBox.Location = New-Object System.Drawing.Point(24, 86)
$successPreviewBox.Size = New-Object System.Drawing.Size(96, 96)
$successPreviewBox.BorderStyle = [System.Windows.Forms.BorderStyle]::FixedSingle

$installedNameLbl = New-Object System.Windows.Forms.Label
$installedNameLbl.Font = New-Object System.Drawing.Font("Segoe UI", 12, [System.Drawing.FontStyle]::Bold)
$installedNameLbl.ForeColor = [System.Drawing.Color]::White
$installedNameLbl.Location = New-Object System.Drawing.Point(136, 88)
$installedNameLbl.Size = New-Object System.Drawing.Size(425, 28)

$installedDetailLbl = New-Object System.Windows.Forms.Label
$installedDetailLbl.Font = New-Object System.Drawing.Font("Segoe UI", 9)
$installedDetailLbl.ForeColor = [System.Drawing.Color]::Silver
$installedDetailLbl.Location = New-Object System.Drawing.Point(136, 120)
$installedDetailLbl.Size = New-Object System.Drawing.Size(425, 86)

$openSettingsBtn = New-Object System.Windows.Forms.Button
$openSettingsBtn.Text = "OPEN CURSOR SETTINGS"
$openSettingsBtn.Location = New-Object System.Drawing.Point(24, 224)
$openSettingsBtn.Size = New-Object System.Drawing.Size(260, 44)
$openSettingsBtn.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$openSettingsBtn.BackColor = [System.Drawing.Color]::FromArgb(37, 99, 235)
$openSettingsBtn.ForeColor = [System.Drawing.Color]::White
$openSettingsBtn.Font = New-Object System.Drawing.Font("Segoe UI", 9.5, [System.Drawing.FontStyle]::Bold)

$changeCursorBtn = New-Object System.Windows.Forms.Button
$changeCursorBtn.Text = "CHANGE CURSOR"
$changeCursorBtn.Location = New-Object System.Drawing.Point(300, 224)
$changeCursorBtn.Size = New-Object System.Drawing.Size(264, 44)
$changeCursorBtn.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$changeCursorBtn.BackColor = [System.Drawing.Color]::FromArgb(36, 36, 48)
$changeCursorBtn.ForeColor = [System.Drawing.Color]::White
$changeCursorBtn.Font = New-Object System.Drawing.Font("Segoe UI", 9.5, [System.Drawing.FontStyle]::Bold)

$restoreSuccessBtn = New-Object System.Windows.Forms.Button
$restoreSuccessBtn.Text = "RESTORE DEFAULT"
$restoreSuccessBtn.Location = New-Object System.Drawing.Point(24, 282)
$restoreSuccessBtn.Size = New-Object System.Drawing.Size(260, 40)
$restoreSuccessBtn.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$restoreSuccessBtn.BackColor = [System.Drawing.Color]::FromArgb(32, 32, 42)
$restoreSuccessBtn.ForeColor = [System.Drawing.Color]::LightCoral

$disableEffectsBtn = New-Object System.Windows.Forms.Button
$disableEffectsBtn.Text = "DISABLE WHIP EFFECTS"
$disableEffectsBtn.Location = New-Object System.Drawing.Point(300, 282)
$disableEffectsBtn.Size = New-Object System.Drawing.Size(264, 40)
$disableEffectsBtn.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$disableEffectsBtn.BackColor = [System.Drawing.Color]::FromArgb(32, 32, 42)
$disableEffectsBtn.ForeColor = [System.Drawing.Color]::Gold
$disableEffectsBtn.Visible = $false

$successFooterLbl = New-Object System.Windows.Forms.Label
$successFooterLbl.Text = "Move your mouse now to see your active Windows cursor! It stays active after closing the website or restarting Windows."
$successFooterLbl.Location = New-Object System.Drawing.Point(24, 344)
$successFooterLbl.Size = New-Object System.Drawing.Size(540, 74)
$successFooterLbl.ForeColor = [System.Drawing.Color]::LightGreen

$successPanel.Controls.AddRange(@(
    $successTitleLbl, $successSubLbl, $successPreviewBox, $installedNameLbl, $installedDetailLbl,
    $openSettingsBtn, $changeCursorBtn, $restoreSuccessBtn, $disableEffectsBtn, $successFooterLbl
))

$form.Controls.Add($setupPanel)
$form.Controls.Add($successPanel)

$script:PackItems = @()
function Populate-InstalledPacksDropdown {
    $installedPacksBox.Items.Clear()
    $script:PackItems = @(Get-InstalledCursorPacks)
    foreach ($p in $script:PackItems) {
        $badge = if ($p.isActive) { " [ACTIVE]" } else { "" }
        [void]$installedPacksBox.Items.Add("$($p.name) ($($p.fileCount) files)$badge")
    }
    if ($installedPacksBox.Items.Count -eq 0) {
        [void]$installedPacksBox.Items.Add("No local packs installed yet — install current folder below")
        $installedPacksBox.SelectedIndex = 0
    }
}

$installedPacksBox.Add_SelectedIndexChanged({
    $idx = $installedPacksBox.SelectedIndex
    if ($idx -ge 0 -and $idx -lt $script:PackItems.Count) {
        $chosen = $script:PackItems[$idx]
        Refresh-PreviewFromFolder -Folder $chosen.folder
    }
})

function Refresh-PreviewFromFolder {
    param([string]$Folder)
    $resolved = Resolve-CursorFolder -StartPath $Folder
    $script:ActiveFolder = $resolved
    $folderBox.Text = $resolved
    $script:ActiveMeta = Read-SchemeMetadata -Folder $resolved

    $curFiles = @(Get-ChildItem -Path $resolved -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -in ".cur", ".ani" })
    $previewTarget = ($curFiles | Where-Object { $_.Name.ToLowerInvariant() -match "normal" -and $_.Extension -eq ".cur" } | Select-Object -First 1)
    if (-not $previewTarget) { $previewTarget = ($curFiles | Where-Object { $_.Extension -eq ".cur" } | Select-Object -First 1) }
    if (-not $previewTarget -and $curFiles.Count -gt 0) { $previewTarget = $curFiles[0] }

    $cursorTitleLbl.Text = $script:ActiveMeta.cursorName
    $cursorInfoLbl.Text = "Detected $($curFiles.Count) Windows cursor files covering Normal, Link, Text, Working, Busy, Precision, Help, Move, Resize & Unavailable states."
    $whipCompanionChk.Visible = $script:ActiveMeta.isWhipPack
    $whipCompanionChk.Checked = $script:ActiveMeta.isWhipPack

    if ($previewTarget) {
        Render-CursorPreviewToBox -Box $previewBox -FilePath $previewTarget.FullName
    }
}

$browseBtn.Add_Click({
    $dlg = New-Object System.Windows.Forms.FolderBrowserDialog
    $dlg.SelectedPath = $folderBox.Text
    if ($dlg.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
        Refresh-PreviewFromFolder -Folder $dlg.SelectedPath
    }
    $dlg.Dispose()
})

$startBridgeBtn.Add_Click({
    Register-ProtocolAndRuntimeCopy
    Start-Process "powershell.exe" -ArgumentList "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$InstalledScript`" -Bridge"
    $setupStatusLbl.ForeColor = [System.Drawing.Color]::LightGreen
    $setupStatusLbl.Text = "Website Bridge started on http://127.0.0.1:$BridgePort and cursorlegends:// protocol registered. Return to the website and click USE THIS CURSOR."
})

$settingsSetupBtn.Add_Click({
    Start-Process "control.exe" -ArgumentList "main.cpl,,1"
})

$openSettingsBtn.Add_Click({
    Start-Process "control.exe" -ArgumentList "main.cpl,,1"
})

$changeCursorBtn.Add_Click({
    $successPanel.Visible = $false
    $setupPanel.Visible = $true
    Populate-InstalledPacksDropdown
})

$disableEffectsBtn.Add_Click({
    Get-Process -Name "CursorLegendsCompanion" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    $successFooterLbl.Text = "Companion desktop effects disabled. Your Windows cursor scheme remains active."
    $disableEffectsBtn.Enabled = $false
})

$restoreHandler = {
    $ans = [System.Windows.Forms.MessageBox]::Show(
        "Restore your original backed-up default Windows mouse cursors?",
        "Restore Default Windows Cursors",
        [System.Windows.Forms.MessageBoxButtons]::YesNo,
        [System.Windows.Forms.MessageBoxIcon]::Question
    )
    if ($ans -eq [System.Windows.Forms.DialogResult]::Yes) {
        Restore-OriginalCursors
        $setupStatusLbl.ForeColor = [System.Drawing.Color]::LightGreen
        $setupStatusLbl.Text = "Default Windows cursors restored cleanly."
        $successFooterLbl.ForeColor = [System.Drawing.Color]::LightSkyBlue
        $successFooterLbl.Text = "Default Windows cursors have been restored."
    }
}

$restoreSetupBtn.Add_Click($restoreHandler)
$restoreSuccessBtn.Add_Click($restoreHandler)

$installBtn.Add_Click({
    $dir = $folderBox.Text.Trim()
    $files = @(Get-ChildItem -Path $dir -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -in ".cur", ".ani" })
    if ($files.Count -eq 0) {
        [System.Windows.Forms.MessageBox]::Show("No .cur or .ani cursor files were found in: $dir", "CURSOR LEGENDS", [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Error)
        return
    }

    $consent = [System.Windows.Forms.MessageBox]::Show(
        "CURSOR LEGENDS requests your permission to install and activate '$($script:ActiveMeta.cursorName)' ($($files.Count) files) locally to:`n$InstallBaseDir`n`nYour existing cursors will be backed up automatically. Apply to Windows now?",
        "Permission Required — Activate Cursor",
        [System.Windows.Forms.MessageBoxButtons]::YesNo,
        [System.Windows.Forms.MessageBoxIcon]::Question
    )
    if ($consent -ne [System.Windows.Forms.DialogResult]::Yes) {
        $setupStatusLbl.Text = "Cancelled by user. No changes were made to Windows."
        return
    }

    try {
        $res = Apply-CursorFolderToWindows -SourceDir $dir -Meta $script:ActiveMeta -ActivateWhipCompanion ($whipCompanionChk.Visible -and $whipCompanionChk.Checked)
        Render-CursorPreviewToBox -Box $successPreviewBox -FilePath $res.PreviewPath
        $installedNameLbl.Text = $script:ActiveMeta.cursorName
        $compText = if ($res.CompanionStarted) { "`nLeather Whip desktop companion activated in System Tray." } elseif ($script:ActiveMeta.isWhipPack) { "`nTo run the optional 60 FPS Leather Whip desktop overlay, build CursorLegendsCompanion.exe from the companion folder." } else { "" }
        $installedDetailLbl.Text = "Verified active scheme: $($res.SchemeTitle)`nApplied $($res.RoleCount) Windows cursor roles to $($res.TargetDir)$compText"
        $disableEffectsBtn.Visible = $res.CompanionStarted
        $disableEffectsBtn.Enabled = $res.CompanionStarted
        $setupPanel.Visible = $false
        $successPanel.Visible = $true
        Populate-InstalledPacksDropdown
    } catch {
        [System.Windows.Forms.MessageBox]::Show("Windows activation verification failed: $($_.Exception.Message)", "CURSOR LEGENDS Error", [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Error)
    }
})

Register-ProtocolAndRuntimeCopy
Populate-InstalledPacksDropdown
Refresh-PreviewFromFolder -Folder $script:ActiveFolder
[void]$form.ShowDialog()
