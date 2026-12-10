const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  shell,
  globalShortcut,
  nativeImage,
  ipcMain,
} = require("electron");
const path = require("path");
const http = require("http");

const CHAT_URL = "https://chat.siba.az";
const ALLOWED_IN_APP_HOSTS = new Set([
  "chat.siba.az",
  "siba.az",
  "www.siba.az",
  "my.siba.az",
  "apex.siba.az",
  "accounts.google.com",
  "appleid.apple.com",
  "github.com",
]);

let mainWindow = null;
let tray = null;
let isQuitting = false;
let localModels = [];

function checkLocalOllama() {
  return new Promise((resolve) => {
    const req = http.get(
      { host: "127.0.0.1", port: 11434, path: "/api/tags", timeout: 1200 },
      (res) => {
        let body = "";
        res.on("data", (chunk) => (body += chunk));
        res.on("end", () => {
          try {
            const parsed = JSON.parse(body);
            const names = (parsed.models || []).map((m) => m.name);
            resolve(names);
          } catch {
            resolve([]);
          }
        });
      }
    );
    req.on("error", () => resolve([]));
    req.on("timeout", () => {
      req.destroy();
      resolve([]);
    });
  });
}

function buildTrayMenu() {
  const localLabel =
    localModels.length > 0
      ? `Local Ollama: ${localModels.length} model(s) ready`
      : "Local Ollama: not detected (optional)";

  const template = [
    { label: "SIBA Canopy v1.0.0", enabled: false },
    { type: "separator" },
    {
      label: "Open SIBA Canopy",
      click: () => showWindow(),
    },
    {
      label: "New Chat",
      click: () => {
        showWindow();
        if (mainWindow) mainWindow.loadURL(CHAT_URL);
      },
    },
    { type: "separator" },
    { label: localLabel, enabled: false },
    {
      label: "Refresh Local Models",
      click: async () => {
        localModels = await checkLocalOllama();
        if (tray) tray.setContextMenu(buildTrayMenu());
      },
    },
    { type: "separator" },
    {
      label: "SIBA Website (siba.az)",
      click: () => shell.openExternal("https://siba.az"),
    },
    {
      label: "SIBA Apex API (apex.siba.az)",
      click: () => shell.openExternal("https://apex.siba.az"),
    },
    {
      label: "azbench Leaderboard",
      click: () => shell.openExternal("https://siba.az/en/azbench/"),
    },
    { type: "separator" },
    {
      label: "Quit SIBA Canopy",
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ];
  return Menu.buildFromTemplate(template);
}

function showWindow() {
  if (!mainWindow) {
    createWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function createAppMenu() {
  const isMac = process.platform === "darwin";
  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: "about" },
              { type: "separator" },
              { role: "hide" },
              { role: "hideOthers" },
              { role: "unhide" },
              { type: "separator" },
              { role: "quit" },
            ],
          },
        ]
      : []),
    {
      label: "Canopy",
      submenu: [
        {
          label: "New Chat",
          accelerator: "CmdOrCtrl+N",
          click: () => mainWindow && mainWindow.loadURL(CHAT_URL),
        },
        {
          label: "Reload",
          accelerator: "CmdOrCtrl+R",
          click: () => mainWindow && mainWindow.webContents.reload(),
        },
        { type: "separator" },
        isMac ? { role: "close" } : { role: "quit" },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1220,
    height: 820,
    minWidth: 420,
    minHeight: 560,
    title: "SIBA Canopy",
    backgroundColor: "#0b0f14",
    autoHideMenuBar: process.platform !== "darwin",
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  mainWindow.loadURL(CHAT_URL);

  mainWindow.webContents.on("did-fail-load", (_ev, errorCode, errorDesc, validatedURL) => {
    if (errorCode === -3) return; // aborted navigation
    if (validatedURL && validatedURL.startsWith("http")) {
      mainWindow.loadFile(path.join(__dirname, "offline.html"), {
        query: { reason: errorDesc || "Network unavailable" },
      });
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (ALLOWED_IN_APP_HOSTS.has(parsed.hostname)) {
        mainWindow.loadURL(url);
        return { action: "deny" };
      }
    } catch {
      // fall through
    }
    shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.on("close", (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

ipcMain.handle("canopy:retry", () => {
  if (mainWindow) mainWindow.loadURL(CHAT_URL);
});

ipcMain.handle("canopy:local-models", async () => {
  localModels = await checkLocalOllama();
  if (tray) tray.setContextMenu(buildTrayMenu());
  return localModels;
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => showWindow());

  app.whenReady().then(async () => {
    createAppMenu();
    createWindow();

    localModels = await checkLocalOllama();
    const trayImg = nativeImage
      .createFromPath(path.join(__dirname, "tray.png"))
      .resize({ width: 18, height: 18 });
    tray = new Tray(trayImg);
    tray.setToolTip("SIBA Canopy — Alt+Space / Cmd+Shift+S");
    tray.setContextMenu(buildTrayMenu());
    tray.on("click", () => {
      if (mainWindow && mainWindow.isVisible()) {
        mainWindow.hide();
      } else {
        showWindow();
      }
    });

    const shortcut = process.platform === "darwin" ? "Command+Shift+S" : "Alt+Space";
    globalShortcut.register(shortcut, () => {
      if (mainWindow && mainWindow.isVisible() && mainWindow.isFocused()) {
        mainWindow.hide();
      } else {
        showWindow();
      }
    });

    app.on("activate", () => showWindow());
  });

  app.on("before-quit", () => {
    isQuitting = true;
    globalShortcut.unregisterAll();
  });
}
