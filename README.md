# SIBA Canopy

**SIBA Canopy** is the desktop app for [SIBA](https://siba.az) AI: `chat.siba.az` in its own window, plus detection of SIBA models running locally in Ollama.

**Download:** https://aghasalim.github.io/siba-canopy/ (or the [latest release](https://github.com/aghasalim/siba-canopy/releases/latest))

| Platform | Files |
|---|---|
| Windows x64 | `-Setup.exe` (installer), `-Portable.exe` |
| macOS (Apple Silicon and Intel) | `.dmg`, `.zip` |
| Linux x64 | `.AppImage`, `.deb` |
| Raspberry Pi / Linux ARM (arm64, armv7l) | `.AppImage`, `.deb` |

The builds are not signed yet, so Windows and macOS show a warning on first start.

## Features
- Desktop window for `chat.siba.az` with persistent sign-in
- Tray / menu bar icon and a global shortcut (`Alt+Space`; `Cmd+Shift+S` on macOS)
- Detects local **Ollama** models on `127.0.0.1:11434`
- Offline screen with retry; sandboxed Electron (`contextIsolation`, no `nodeIntegration`, `sandbox`)

## Build locally
```bash
npm install
npm run build:win     # Windows x64 installer + portable
npm run build:mac     # macOS arm64 + x64 (.dmg, .zip), needs a Mac
npm run build:linux   # Linux x64, arm64, armv7l (.AppImage, .deb), needs Linux
```

## Releases
Push a tag `v*` and GitHub Actions builds every platform and attaches the files to a GitHub release.

## License
Apache-2.0 — "SÜNİ İNTELLEKT BİZNES AVTOMATLAŞDIRMA" MMC (SIBA), Baku.
