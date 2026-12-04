# CURSOR LEGENDS — Windows EXE & MSI Installer Build Guide

This folder contains the complete source code to build a **genuine Windows `.exe` executable** AND a **genuine Windows `.msi` installer package** for Windows 10 & Windows 11.

## Prerequisites (Windows 10 / 11 Build Machine)

1. Install the [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0).
2. *(Optional, for `.msi` builds)* Install [WiX Toolset v4 or v5](https://wixtoolset.org/):
   ```powershell
   dotnet tool install --global wix
   ```

---

## Step 1: Build Both Standalone `.exe` Apps

From the repository root:

```powershell
# 1. Build the Windows Companion Overlay (CursorLegendsCompanion.exe)
dotnet publish .\windows-companion\CursorForgeCompanion.csproj `
  -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true `
  -o .\windows-companion\publish

# 2. Build the Windows Installer & Manager UI (CursorLegendsInstaller.exe)
dotnet publish .\windows-installer\CursorForgeInstaller.csproj `
  -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true `
  -o .\windows-installer\publish
```

## Step 2: Build the Genuine `.msi` Installer (`CursorLegendsSetup.msi`)

```powershell
wix build .\windows-installer\CursorLegends.wxs -o .\windows-installer\CursorLegendsSetup.msi
```

The resulting `CursorLegendsSetup.msi`:
- Installs `CursorLegendsInstaller.exe`, `CursorLegendsCompanion.exe`, and the **Long Leather Whip (`.cur` & `.ani`)** into `%LOCALAPPDATA%\CursorLegends` (per-user, no UAC prompt needed).
- Creates Start Menu shortcuts to launch the Installer, start the Companion Whip Overlay, or **Restore Default Windows Cursors** at any time.
- Registers a standard Windows Add/Remove Programs uninstaller.

---

## Quick Usage Without Compiling (PowerShell Bundle)

Every downloaded **Windows Installer Bundle (`.zip`)** from the CURSOR LEGENDS website already contains `CursorForge-Installer.ps1`, `.bat` launchers, and all 5 `.cur`/`.ani` cursor binaries:

```powershell
powershell -ExecutionPolicy Bypass -File .\CursorForge-Installer.ps1
powershell -ExecutionPolicy Bypass -File .\CursorForge-Installer.ps1 -Restore
powershell -ExecutionPolicy Bypass -File .\CursorForge-Installer.ps1 -Uninstall
```
