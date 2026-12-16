const { app, BrowserWindow, Tray, Menu, powerSaveBlocker } = require('electron');

const APP_URL = process.env.MUSESIX_URL || 'https://ais-pre-dzg2hqeqgyravtqnerjpro-1039531929560.europe-west2.run.app';
let mainWindow = null;
let powerSaveId = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 390,
    minHeight: 680,
    title: 'Muse Six — Music, Lyrics & Lossless Listening',
    backgroundColor: '#06090F',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.loadURL(APP_URL);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  // Keep background audio playing smoothly even when minimized
  powerSaveId = powerSaveBlocker.start('prevent-app-suspension');
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (powerSaveId !== null && powerSaveBlocker.isStarted(powerSaveId)) {
    powerSaveBlocker.stop(powerSaveId);
  }
  if (process.platform !== 'darwin') app.quit();
});
