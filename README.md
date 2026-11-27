# FlipBook Reader for Windows

A fast, tactile desktop PDF reader for Windows crafted by **OpenFrontier Labs** and developed by **Anurag Pareek** — featuring realistic 3D page-turning physics, smooth continuous vertical scroll, zooming, bookmarks, depth-synced physical sticky tabs, highlights, margin sticky notes, pinned reference cards, 3× HD snip capture, magnifying lens, focus reading curtain, and offline ambient background soundscapes.

---

## Download & Run (`.exe`)

Pre-built Windows (`x64`) executables are published automatically on **GitHub Releases**:

1. Open **[Releases](https://github.com/anuragpareek016/flipbook-reader-windows/releases/latest)**.
2. Download either:
   - **`FlipBook-Reader-Setup-1.0.0-win-x64.exe`** — Windows installer (creates Desktop & Start Menu shortcuts + `.pdf` file association)
   - **`FlipBook-Reader-Portable-1.0.0-win-x64.exe`** — Single standalone portable `.exe` (no installation needed; double-click to run)
3. Open any PDF via **Open PDF File…** (`Ctrl+O`), drag-and-drop onto the window, or **Open with FlipBook Reader** from Windows Explorer.

---

## Clone & Build `.exe` from Source

Requires **Node.js 20+** (Windows 10/11 64-bit recommended for `.exe` installer packaging):

```powershell
git clone https://github.com/anuragpareek016/flipbook-reader-windows.git
cd flipbook-reader-windows
npm install
npm start
```

To build the hardened, bundled Windows installer & portable `.exe` into `dist\`:

```powershell
npm run dist:win
```

Output binaries in `dist/`:
- `FlipBook-Reader-Setup-1.0.0-win-x64.exe`
- `FlipBook-Reader-Portable-1.0.0-win-x64.exe`

---

## Key Windows Features & Shortcuts

| Action | Shortcut |
| --- | --- |
| Open PDF File | `Ctrl+O` |
| Recent Books Library | `L` |
| Search inside PDF | `Ctrl+F` |
| Next / Previous Page | `→` / `←` or `PgDn` / `PgUp` |
| Zoom In / Out / Reset | `+` / `-` / `0` or `Ctrl+Scroll` |
| Pin Page Reference Card | `P` (pinch/Ctrl+Scroll & two-finger drag inside card) |
| Magnifying Glass / Focus Curtain / Snip | `M` / `R` / `S` |
| Bookmark / Add Sticky Tab | `B` / `Shift+B` |
| Dark Mode Reading / Paper Texture | `D` / `G` |
| Full Screen | `F` or `F11` |
| Keyboard & Gesture Shortcuts | `?` |

User library & annotations are saved locally in `%LOCALAPPDATA%\FlipBook Reader`.

---

© 2026 OpenFrontier Labs.
