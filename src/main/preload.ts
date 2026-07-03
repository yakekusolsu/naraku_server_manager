import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { AppApi } from '../shared/types';

const api: AppApi = {
  profiles: {
    list: () => ipcRenderer.invoke('profiles:list'),
    save: (profile) => ipcRenderer.invoke('profiles:save', profile),
    remove: (id) => ipcRenderer.invoke('profiles:remove', id),
    exportSettings: () => ipcRenderer.invoke('profiles:export'),
    importSettings: () => ipcRenderer.invoke('profiles:import')
  },
  ssh: {
    test: (profile) => ipcRenderer.invoke('ssh:test', profile),
    connect: (serverId) => ipcRenderer.invoke('ssh:connect', serverId),
    disconnect: (serverId) => ipcRenderer.invoke('ssh:disconnect', serverId),
    exec: (serverId, command) => ipcRenderer.invoke('ssh:exec', serverId, command),
    control: (serverId, action) => ipcRenderer.invoke('ssh:control', serverId, action),
    metrics: (serverId) => ipcRenderer.invoke('ssh:metrics', serverId),
    startLog: (serverId) => ipcRenderer.invoke('ssh:log:start', serverId),
    stopLog: (serverId) => ipcRenderer.invoke('ssh:log:stop', serverId),
    onLog: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, payload: { serverId: string; line: string }) => listener(payload);
      ipcRenderer.on('ssh:log:data', handler);
      return () => ipcRenderer.removeListener('ssh:log:data', handler);
    }
  },
  sftp: {
    list: (serverId, remotePath) => ipcRenderer.invoke('sftp:list', serverId, remotePath),
    read: (serverId, remotePath) => ipcRenderer.invoke('sftp:read', serverId, remotePath),
    write: (serverId, remotePath, content) => ipcRenderer.invoke('sftp:write', serverId, remotePath, content),
    mkdir: (serverId, remotePath) => ipcRenderer.invoke('sftp:mkdir', serverId, remotePath),
    rename: (serverId, oldPath, newPath) => ipcRenderer.invoke('sftp:rename', serverId, oldPath, newPath),
    remove: (serverId, remotePath) => ipcRenderer.invoke('sftp:remove', serverId, remotePath),
    upload: (serverId, localPath, remotePath) => ipcRenderer.invoke('sftp:upload', serverId, localPath, remotePath),
    download: (serverId, remotePath) => ipcRenderer.invoke('sftp:download', serverId, remotePath),
    getPathForFile: (file) => webUtils.getPathForFile(file)
  },
  minecraft: {
    plugins: (serverId) => ipcRenderer.invoke('minecraft:plugins', serverId),
    disablePlugin: (serverId, remotePath) => ipcRenderer.invoke('minecraft:plugin:disable', serverId, remotePath),
    enablePlugin: (serverId, remotePath) => ipcRenderer.invoke('minecraft:plugin:enable', serverId, remotePath),
    properties: (serverId) => ipcRenderer.invoke('minecraft:properties', serverId),
    saveProperties: (serverId, values) => ipcRenderer.invoke('minecraft:properties:save', serverId, values),
    worlds: (serverId) => ipcRenderer.invoke('minecraft:worlds', serverId),
    backups: (serverId) => ipcRenderer.invoke('minecraft:backups', serverId),
    createBackup: (serverId, sourcePath) => ipcRenderer.invoke('minecraft:backup:create', serverId, sourcePath),
    restoreBackup: (serverId, backupPath, targetPath) => ipcRenderer.invoke('minecraft:backup:restore', serverId, backupPath, targetPath),
    exportServerData: (serverId) => ipcRenderer.invoke('minecraft:server:export', serverId),
    applyResourcePack: (serverId, localPath, publicUrl, prompt, required) => ipcRenderer.invoke('minecraft:resource-pack:apply', serverId, localPath, publicUrl, prompt, required),
    setResourcePackEnabled: (serverId, enabled, publicUrl, prompt, required) => ipcRenderer.invoke('minecraft:resource-pack:enabled', serverId, enabled, publicUrl, prompt, required),
    itemsAdderRealtimeApply: (serverId) => ipcRenderer.invoke('minecraft:itemsadder:realtime', serverId),
    broadcast: (serverId, message) => ipcRenderer.invoke('minecraft:broadcast', serverId, message),
    title: (serverId, message) => ipcRenderer.invoke('minecraft:title', serverId, message),
    enableRcon: (serverId) => ipcRenderer.invoke('minecraft:rcon:enable', serverId)
  }
};

contextBridge.exposeInMainWorld('nsm', api);
