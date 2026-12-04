# CURSOR LEGENDS Companion App (Optional Windows System-Wide Effects)

The **CURSOR LEGENDS Companion** is a standalone Windows 10/11 desktop companion application (`WS_EX_TRANSPARENT | WS_EX_LAYERED | WS_EX_TOPMOST` click-through overlay) that renders real-time animated cursor effects and the **Realistic Leather Whip** across your entire Windows desktop:

- **Realistic Leather Whip Overlay**: Flexible Verlet-chain dark-brown braided whip with stitched handle, gravity/inertia, delayed tip whip waves, WHIP MODE (hold left-click & release to strike), recoil, and supersonic shockwaves.
- **Elemental Visual Effects**: Fire, Lightning, Shadow, Ice, or None + click shockwaves.
- **Settings GUI + System Tray**: Double-click the tray icon (or launch normally) to adjust whip length, toggle WHIP MODE, toggle sound synthesis, switch elemental trails, or pause rendering (`0% CPU`).
- **Low CPU/GPU & 100% Non-Invasive**: Automatically sleeps when the mouse rests idle and uses Win32 click-through flags so left/right clicks, scrolling, dragging, games, and text selection remain completely unaffected.

## Build Standalone Executable (`.exe`)

Requires [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0) on Windows 10 or Windows 11:

```powershell
cd windows-companion
dotnet publish -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true
```

Output path: `bin\Release\net8.0-windows\win-x64\publish\CursorLegendsCompanion.exe`.
Run `CursorLegendsCompanion.exe --minimized` to start directly in the Windows System Tray.
