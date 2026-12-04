# CURSOR LEGENDS — Complete Website & Windows Desktop System

A complete custom mouse cursor platform pairing a static **GitHub Pages** web application (**CURSOR LEGENDS**) with a genuine **Windows 10/11 Desktop Installer (`.exe` / `.msi` / `.ps1`)** and an optional low-CPU **Windows Desktop Companion App** for real-time animated Leather Whip and elemental trails.

---

## 1. Website (GitHub Pages Static Hosting)

- **Zero backend required**: Static React + Vite + TypeScript bundle configured with `base: './'` in `vite.config.ts`, relative `./cursors/` binaries, ES-imported images, and hash routing (`#whip-arena`, `#cursor/<slug>`).
- **96+ Cursor Packs / 480+ Variants**: Multi-DPI (`32×32`, `48×48`, `64×64`) `.cur` and animated `.ani` files across 10 categories: Anime (`Naruto`, `One Piece`, `Dragon Ball`, `Bleach`, `Jujutsu Kaisen`, `Demon Slayer`, `Solo Leveling`, `Attack on Titan`, `Chainsaw Man`), Legendary, Gaming (`Minecraft`, `Roblox`, `Fortnite`, `GTA`, `Valorant`, `CS2`, `Elden Ring`), Dark & Horror, Fantasy & Mythical, 3D Cursors, Neon & Cyberpunk, Minimal & Aesthetic, Weapons, and Rare & Exclusive.
- **Live Browser Preview & Cinematic Effects**:
  - Instant multi-state CSS cursor application (`Normal`, `Pointer`, `Text`) preserving normal clicking, scrolling, dragging, and text selection.
  - Non-blocking HTML5 Canvas VFX overlay (`SiteEffectsOverlay.tsx`) supporting neon button-hover glow, expanding click shockwaves, Fire, Lightning, Shadow, Ice, character-matched Aura, and interactive Leather Whip physics.
  - Floating switcher dock (`SiteCursorDock.tsx`) with instant cursor switching and one-click **Restore Original Cursor**.
- **WHIP ARENA**: Dedicated interactive 3D-shaded testing sandbox featuring Verlet rope physics, WHIP MODE charge-and-release strikes, Web Audio procedural bullwhip synthesis, virtual targets, shockwaves, sparks, motion blur, and elemental VFX presets.

> **Important Scope Note**: GitHub Pages hosts the website statically. Browser CSS/Canvas previews run strictly inside the browser tab and never modify Windows OS settings. Windows cursors and desktop-wide whip overlays require the separate Windows installer / companion app below.

---

## 2. Deploying to GitHub Pages

1. Push this repository to GitHub with `main` as your default branch.
2. Open your repository **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **GitHub Actions**.
4. The workflow at `.github/workflows/deploy.yml` builds (`npm ci && npm run build`) and publishes `dist/` automatically on every push to `main`.

### Local Development & Static Build
```bash
npm install
npm run dev       # Development server on port 3000
npm run build     # Production static build -> dist/
npm run preview   # Preview static dist/ locally
```

---

## 3. Separate Windows Installer (`EXE`, `MSI`, & `PowerShell`)

Located in `/windows-installer/`:
- Installs `.cur` and `.ani` packs (including the **Long Leather Whip**) locally into `%LOCALAPPDATA%\CursorLegends\Cursors`, persisting even after the website is closed or deleted.
- Requests explicit user permission before changing Windows Registry keys (`HKCU\Control Panel\Cursors`) and refreshes live via `SystemParametersInfo(SPI_SETCURSORS)`.
- Automatically backs up the user's original Windows cursors (`original-cursors-backup.json`).
- Includes **Start/Stop Companion**, **Restore Default Windows Cursors**, and **Uninstall** controls.
- Downloadable directly from any cursor page or the Windows Install Guide as a ready-to-run `.zip` bundle (`1-Install-Cursors.bat`, `2-Restore-Windows-Defaults.bat`, `3-Uninstall-CursorLegends.bat`, PowerShell GUI, C# `.csproj`, and WiX `.wxs`).

See [`windows-installer/BUILD_WINDOWS_INSTALLER.md`](windows-installer/BUILD_WINDOWS_INSTALLER.md) for `.exe` (`dotnet publish`) and `.msi` (`wix build`) build commands.

---

## 4. Optional Windows Companion App (`/windows-companion`)

A lightweight `.NET 8` Win32 click-through transparent overlay (`WS_EX_TRANSPARENT | WS_EX_LAYERED | WS_EX_TOPMOST`):
- Renders the complete **Braided Dark-Brown Leather Whip** with realistic handle, inertia/gravity, delayed tip motion, **WHIP MODE** (hold left-click to charge, release to strike), recoil, shockwaves, and optional bullwhip crack sound across the entire Windows desktop.
- Includes a GUI Settings Control Panel & System Tray menu to toggle Fire, Lightning, Shadow, Ice, Leather Whip, Sound, Pause (`0% CPU`), or Exit.
- Uses idle-sleep optimization and non-blocking click-through flags so normal left/right clicks, dragging, scrolling, games, and applications work undisturbed.

See [`windows-companion/BUILD_COMPANION.md`](windows-companion/BUILD_COMPANION.md) for standalone `.exe` build instructions.
