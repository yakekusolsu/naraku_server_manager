import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import path from 'node:path';
import type { ServerProfile } from '../shared/types';
import { ProfileStore } from './services/profileStore';
import { SshService } from './services/sshService';

const sshService = new SshService();
let profileStore: ProfileStore;

let mainWindow: BrowserWindow | null = null;

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1120,
    minHeight: 720,
    backgroundColor: '#101418',
    title: 'Naraku Server Manager',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }
}

function registerIpc(): void {
  profileStore = new ProfileStore();

  sshService.setLogHandler((payload) => {
    mainWindow?.webContents.send('ssh:log:data', payload);
  });

  ipcMain.handle('profiles:list', () => profileStore.listSafe());
  ipcMain.handle('profiles:save', (_event, profile: ServerProfile) => profileStore.save(profile));
  ipcMain.handle('profiles:export', () => profileStore.exportSettings());
  ipcMain.handle('profiles:import', async () => {
    const options: Electron.OpenDialogOptions = {
      title: 'Import NSM SSH settings',
      properties: ['openFile'],
      filters: [{ name: 'NSM SSH settings', extensions: ['json'] }]
    };
    const result = mainWindow ? await dialog.showOpenDialog(mainWindow, options) : await dialog.showOpenDialog(options);
    if (result.canceled || !result.filePaths[0]) {
      return null;
    }
    return profileStore.importSettings(result.filePaths[0]);
  });
  ipcMain.handle('profiles:remove', (_event, id: string) => {
    sshService.disconnect(id);
    return profileStore.remove(id);
  });

  ipcMain.handle('ssh:test', (_event, profile: ServerProfile) => sshService.test(profile));
  ipcMain.handle('ssh:connect', async (_event, serverId: string) => {
    const profile = await profileStore.get(serverId);
    await sshService.connect(profile);
    return { serverId, status: 'connected' };
  });
  ipcMain.handle('ssh:disconnect', (_event, serverId: string) => {
    sshService.disconnect(serverId);
    return { serverId, status: 'disconnected' };
  });
  ipcMain.handle('ssh:exec', (_event, serverId: string, command: string) => sshService.exec(serverId, command));
  ipcMain.handle('ssh:control', (_event, serverId: string, action: 'start' | 'stop' | 'restart' | 'kill') => sshService.control(serverId, action));
  ipcMain.handle('ssh:metrics', (_event, serverId: string) => sshService.metrics(serverId));
  ipcMain.handle('ssh:log:start', (_event, serverId: string) => sshService.startLog(serverId));
  ipcMain.handle('ssh:log:stop', (_event, serverId: string) => sshService.stopLog(serverId));

  ipcMain.handle('sftp:list', (_event, serverId: string, remotePath: string) => sshService.list(serverId, remotePath));
  ipcMain.handle('sftp:read', (_event, serverId: string, remotePath: string) => sshService.read(serverId, remotePath));
  ipcMain.handle('sftp:write', (_event, serverId: string, remotePath: string, content: string) => sshService.write(serverId, remotePath, content));
  ipcMain.handle('sftp:mkdir', (_event, serverId: string, remotePath: string) => sshService.mkdir(serverId, remotePath));
  ipcMain.handle('sftp:rename', (_event, serverId: string, oldPath: string, newPath: string) => sshService.rename(serverId, oldPath, newPath));
  ipcMain.handle('sftp:remove', (_event, serverId: string, remotePath: string) => sshService.remove(serverId, remotePath));
  ipcMain.handle('sftp:upload', (_event, serverId: string, localPath: string, remotePath: string) => sshService.upload(serverId, localPath, remotePath));
  ipcMain.handle('sftp:download', (_event, serverId: string, remotePath: string) => sshService.download(serverId, remotePath));

  ipcMain.handle('minecraft:plugins', (_event, serverId: string) => sshService.plugins(serverId));
  ipcMain.handle('minecraft:plugin:disable', (_event, serverId: string, remotePath: string) => sshService.disablePlugin(serverId, remotePath));
  ipcMain.handle('minecraft:plugin:enable', (_event, serverId: string, remotePath: string) => sshService.enablePlugin(serverId, remotePath));
  ipcMain.handle('minecraft:properties', (_event, serverId: string) => sshService.properties(serverId));
  ipcMain.handle('minecraft:properties:save', (_event, serverId: string, values: Record<string, string>) => sshService.saveProperties(serverId, values));
  ipcMain.handle('minecraft:worlds', (_event, serverId: string) => sshService.worlds(serverId));
  ipcMain.handle('minecraft:backups', (_event, serverId: string) => sshService.backups(serverId));
  ipcMain.handle('minecraft:backup:create', (_event, serverId: string, sourcePath: string) => sshService.createBackup(serverId, sourcePath));
  ipcMain.handle('minecraft:backup:restore', (_event, serverId: string, backupPath: string, targetPath: string) =>
    sshService.restoreBackup(serverId, backupPath, targetPath)
  );
  ipcMain.handle('minecraft:server:export', (_event, serverId: string) => sshService.exportServerData(serverId));
  ipcMain.handle('minecraft:resource-pack:apply', (_event, serverId: string, localPath: string, publicUrl: string, prompt: string, required: boolean) =>
    sshService.applyResourcePack(serverId, localPath, publicUrl, prompt, required)
  );
  ipcMain.handle('minecraft:resource-pack:enabled', (_event, serverId: string, enabled: boolean, publicUrl?: string, prompt?: string, required?: boolean) =>
    sshService.setResourcePackEnabled(serverId, enabled, publicUrl, prompt, required)
  );
  ipcMain.handle('minecraft:itemsadder:realtime', (_event, serverId: string) => sshService.itemsAdderRealtimeApply(serverId));
  ipcMain.handle('minecraft:broadcast', (_event, serverId: string, message: string) => sshService.broadcast(serverId, message));
  ipcMain.handle('minecraft:title', (_event, serverId: string, message: string) => sshService.title(serverId, message));
  ipcMain.handle('minecraft:rcon:enable', (_event, serverId: string) => sshService.enableRcon(serverId));
}

app.whenReady().then(() => {
  registerIpc();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
