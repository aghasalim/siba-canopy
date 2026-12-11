const { app, BrowserWindow, WebContentsView, Menu, Tray, shell, globalShortcut, nativeImage, nativeTheme, ipcMain } = require("electron");
const path = require("path");
const http = require("http");

// Straight into the chat, in the system language when SIBA Chat has it (az, ru, en), otherwise Azerbaijani.
const chatUrl = () => `https://chat.siba.az/${["az", "ru", "en"].find((l) => app.getLocale().startsWith(l)) || "az"}/chat/`;
const ALLOWED_IN_APP_HOSTS = new Set(["chat.siba.az", "siba.az", "www.siba.az", "my.siba.az", "apex.siba.az", "accounts.google.com", "appleid.apple.com", "github.com"]);
// The only addresses the shell may ask to open in the browser: it sends a key, never a URL.
const LINKS = {
  website: "https://siba.az",
  apex: "https://apex.siba.az",
  azbench: "https://siba.az/en/azbench/",
  ollama: "https://ollama.com/download",
  repo: "https://github.com/aghasalim/siba-canopy",
};
// Must match --side / --top / --gap in shell.css: the chat page is a separate view laid over the shell's empty panel.
const SIDE = 56, TOP = 44, GAP = 8;
const isMac = process.platform === "darwin";

let win = null;
let chat = null;
let tray = null;
let isQuitting = false;
let localModels = [];
let page = "chat"; // "chat" | "models"
let offline = null; // null, or the reason the chat page failed to load

function checkLocalOllama() {
  return new Promise((resolve) => {
    const req = http.get({ host: "127.0.0.1", port: 11434, path: "/api/tags", timeout: 1200 }, (res) => {
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => {
        try {
          resolve((JSON.parse(body).models || []).map((m) => String(m.name)));
        } catch {
          resolve([]);
        }
      });
    });
    req.on("error", () => resolve([]));
    req.on("timeout", () => {
      req.destroy();
      resolve([]);
    });
  });
}

async function refreshModels() {
  localModels = await checkLocalOllama();
  if (tray) tray.setContextMenu(buildTrayMenu());
  return localModels;
}

function layout() {
  if (!win || !chat) return;
  const [w, h] = win.getContentSize();
  chat.setBounds({ x: SIDE, y: TOP, width: Math.max(0, w - SIDE - GAP), height: Math.max(0, h - TOP - GAP) });
  chat.setVisible(page === "chat" && !offline);
}

function pushState() {
  layout();
  if (win) win.webContents.send("canopy:state", { page, offline, version: app.getVersion() });
}

function go(next) {
  if (next !== "chat" && next !== "models") return;
  page = next;
  pushState();
  if (page === "chat" && chat && !offline) chat.webContents.focus();
}

function loadChat() {
  offline = null;
  page = "chat";
  pushState();
  if (chat) chat.webContents.loadURL(chatUrl());
}

const OVERLAY = { color: "#f3f3f1", symbolColor: "#1b1b1b", height: TOP };

function buildTrayMenu() {
  return Menu.buildFromTemplate([
    { label: `SIBA Canopy ${app.getVersion()}`, enabled: false },
    { type: "separator" },
    { label: "Open SIBA Canopy", click: () => showWindow() },
    { label: "New chat", click: () => { showWindow(); loadChat(); } },
    { type: "separator" },
    { label: localModels.length ? `Local models: ${localModels.length}` : "Local models: Ollama not found", click: () => { showWindow(); go("models"); } },
    { type: "separator" },
    { label: "Quit SIBA Canopy", click: () => { isQuitting = true; app.quit(); } },
  ]);
}

function showWindow() {
  if (!win) return createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function createAppMenu() {
  const template = [
    ...(isMac ? [{ label: app.name, submenu: [{ role: "about" }, { type: "separator" }, { role: "hide" }, { role: "hideOthers" }, { role: "unhide" }, { type: "separator" }, { role: "quit" }] }] : []),
    {
      label: "Canopy",
      submenu: [
        { label: "New chat", accelerator: "CmdOrCtrl+N", click: () => loadChat() },
        { label: "Chat", accelerator: "CmdOrCtrl+1", click: () => go("chat") },
        { label: "Local models", accelerator: "CmdOrCtrl+2", click: () => go("models") },
        { label: "Reload", accelerator: "CmdOrCtrl+R", click: () => (offline ? loadChat() : chat && chat.webContents.reload()) },
        { type: "separator" },
        isMac ? { role: "close" } : { role: "quit" },
      ],
    },
    { label: "Edit", submenu: [{ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }] },
    {
      label: "View",
      submenu: [
        { label: "Actual size", accelerator: "CmdOrCtrl+0", click: () => chat && chat.webContents.setZoomLevel(0) },
        { label: "Zoom in", accelerator: "CmdOrCtrl+=", click: () => chat && chat.webContents.setZoomLevel(chat.webContents.getZoomLevel() + 0.5) },
        { label: "Zoom out", accelerator: "CmdOrCtrl+-", click: () => chat && chat.webContents.setZoomLevel(chat.webContents.getZoomLevel() - 0.5) },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 760,
    minHeight: 520,
    title: "SIBA Canopy",
    backgroundColor: "#f3f3f1",
    autoHideMenuBar: true,
    // macOS: traffic lights sit in the sidebar. Windows: our own top bar with the system buttons drawn over it.
    // Linux keeps the system frame, where an overlay is not dependable.
    ...(isMac ? { titleBarStyle: "hiddenInset" } : process.platform === "win32" ? { titleBarStyle: "hidden", titleBarOverlay: OVERLAY } : {}),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.loadFile(path.join(__dirname, "shell.html"));
  // The shell is a local page and never leaves it.
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("did-finish-load", pushState);

  chat = new WebContentsView({ webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true } });
  if (chat.setBorderRadius) chat.setBorderRadius(12);
  win.contentView.addChildView(chat);
  chat.webContents.loadURL(chatUrl());

  chat.webContents.on("did-fail-load", (_e, code, desc, url, isMainFrame) => {
    if (!isMainFrame || code === -3) return; // -3: a navigation that was replaced by another
    offline = desc || "Network unavailable";
    pushState();
  });
  chat.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === "https:" && ALLOWED_IN_APP_HOSTS.has(parsed.hostname)) chat.webContents.loadURL(url);
      else if (parsed.protocol === "https:" || parsed.protocol === "mailto:") shell.openExternal(url);
    } catch {
      // not a URL: ignore
    }
    return { action: "deny" };
  });

  win.on("resize", layout);
  win.on("close", (event) => {
    if (!isQuitting) {
      event.preventDefault();
      win.hide();
    }
  });
  win.on("closed", () => {
    win = null;
    chat = null;
  });
  layout();
}

// Only the shell may call these.
const fromShell = (e) => win && e.sender === win.webContents;
ipcMain.handle("canopy:go", (e, next) => fromShell(e) && go(next));
ipcMain.handle("canopy:retry", (e) => fromShell(e) && loadChat());
ipcMain.handle("canopy:open", (e, key) => fromShell(e) && Object.hasOwn(LINKS, key) && shell.openExternal(LINKS[key]));
ipcMain.handle("canopy:local-models", (e) => (fromShell(e) ? refreshModels() : []));

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => showWindow());

  // SIBA Chat is a light page, so the frame around it is light on every system.
  nativeTheme.themeSource = "light";

  app.whenReady().then(async () => {
    createAppMenu();
    createWindow();

    await refreshModels();
    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, "tray.png")).resize({ width: 18, height: 18 }));
    tray.setToolTip("SIBA Canopy");
    tray.setContextMenu(buildTrayMenu());
    tray.on("click", () => (win && win.isVisible() ? win.hide() : showWindow()));

    globalShortcut.register(isMac ? "Command+Shift+S" : "Alt+Space", () => {
      if (win && win.isVisible() && win.isFocused()) win.hide();
      else showWindow();
    });
    app.on("activate", () => showWindow());
  });

  app.on("before-quit", () => {
    isQuitting = true;
    globalShortcut.unregisterAll();
  });
}
