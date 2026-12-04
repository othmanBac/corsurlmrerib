# CURSOR LEGENDS — Windows EXE, MSI & Desktop Bridge Guide

This folder contains the complete source code for the **CURSOR LEGENDS Windows Desktop Application** (`CursorLegendsInstaller.exe` + `CursorLegendsSetup.msi` + `CursorForge-Installer.ps1`), providing real Windows 10 & Windows 11 cursor installation, scheme registration, Registry/Win32 verification, `cursorlegends://` custom URI protocol activation, and a local loopback Website Bridge (`http://127.0.0.1:47821`).

## How Website -> Windows Activation Works (GitHub Pages Safe)

Static GitHub Pages sites run inside a browser sandbox and **cannot** modify Windows mouse settings directly. Instead, **USE THIS CURSOR** communicates securely with the separately installed Windows Desktop App:

1. **Loopback Bridge (`127.0.0.1:47821`)**: When the Windows app is running (`--bridge` or `5-Start-Desktop-Bridge.bat`), clicking **USE THIS CURSOR** detects installed packs, transfers any missing `.cur`/`.ani` binaries, prompts the user with an explicit native Windows **Yes/No permission dialog**, copies all 15 files into `%LOCALAPPDATA%\CursorLegends\Cursors\<slug>`, registers the Windows cursor scheme in `HKCU\Control Panel\Cursors` & `Schemes`, calls `SystemParametersInfo(SPI_SETCURSORS)`, and **verifies** via Registry + disk header check + `GetCursor()` before reporting **`CURSOR ACTIVATED SUCCESSFULLY`**.
2. **Custom URI Protocol (`cursorlegends://`)**: Automatically registered in `HKCU\Software\Classes\cursorlegends` during installation so the website can launch the installed Windows activator directly.
3. **Zero-Compile PowerShell Bundle**: Every downloaded `-windows-installer.zip` includes `1-Install-Cursors.bat`, `2-Restore-Windows-Defaults.bat`, `3-Uninstall-CursorLegends.bat`, and `5-Start-Desktop-Bridge.bat`.

---

## Automated GitHub Actions Build (`.exe` & `.msi`)

See `/.github/workflows/build-windows-installer.yml` — runs on `windows-latest` with .NET 8 SDK + WiX Toolset v4 to produce:
- `CursorLegendsInstaller.exe`
- `CursorLegendsCompanion.exe`
- `CursorLegendsSetup.msi`

## Manual Local Build Commands (Windows 10 / 11)

```powershell
dotnet tool install --global wix

dotnet publish .\windows-companion\CursorForgeCompanion.csproj `
  -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true `
  -o .\windows-companion\publish

dotnet publish .\windows-installer\CursorForgeInstaller.csproj `
  -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true `
  -o .\windows-installer\publish

wix build .\windows-installer\CursorLegends.wxs -o .\windows-installer\CursorLegendsSetup.msi
```
