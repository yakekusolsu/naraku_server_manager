export type AuthType = 'password' | 'privateKey';

export type ServerStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface ServerProfile {
  id: string;
  name: string;
  host: string;
  port: number;
  username: string;
  authType: AuthType;
  password?: string;
  privateKeyPath?: string;
  passphrase?: string;
  sudoPassword?: string;
  rootPath: string;
  serviceName: string;
  startCommand: string;
  stopCommand: string;
  restartCommand: string;
  killCommand: string;
  logPath: string;
  tpsCommand?: string;
}

export type SafeServerProfile = Omit<ServerProfile, 'password' | 'passphrase' | 'sudoPassword'> & {
  hasPassword: boolean;
  hasPassphrase: boolean;
  hasSudoPassword: boolean;
};

export interface ConnectionState {
  serverId: string;
  status: ServerStatus;
  message?: string;
}

export interface ExecResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

export interface FileEntry {
  name: string;
  path: string;
  type: 'file' | 'directory' | 'symlink' | 'other';
  size: number;
  modifiedAt: number;
  permissions: string;
}

export interface PluginInfo {
  name: string;
  fileName: string;
  remotePath: string;
  version: string;
  size: number;
  modifiedAt: number;
  enabled: boolean;
}

export interface DashboardMetrics {
  status: string;
  cpuPercent: number | null;
  ramUsedMb: number | null;
  ramTotalMb: number | null;
  diskUsedPercent: number | null;
  loadAverage: string;
  tps: string | null;
  onlinePlayers: string | null;
  minecraftVersion: string | null;
  uptime: string;
  sampledAt: number;
}

export interface FileReadResult {
  path: string;
  content: string;
  encoding: 'utf8';
}

export interface BackupEntry {
  name: string;
  path: string;
  size: number;
  modifiedAt: number;
}

export interface PropertiesMap {
  [key: string]: string;
}

export interface DownloadResult {
  localPath: string;
}

export interface ResourcePackApplyResult {
  fileName: string;
  remotePath: string;
  publicUrl: string;
  sha1: string;
}

export interface AppApi {
  profiles: {
    list: () => Promise<SafeServerProfile[]>;
    save: (profile: ServerProfile) => Promise<SafeServerProfile[]>;
    remove: (id: string) => Promise<SafeServerProfile[]>;
    exportSettings: () => Promise<DownloadResult>;
    importSettings: () => Promise<SafeServerProfile[] | null>;
  };
  ssh: {
    test: (profile: ServerProfile) => Promise<ExecResult>;
    connect: (serverId: string) => Promise<ConnectionState>;
    disconnect: (serverId: string) => Promise<ConnectionState>;
    exec: (serverId: string, command: string) => Promise<ExecResult>;
    control: (serverId: string, action: 'start' | 'stop' | 'restart' | 'kill') => Promise<ExecResult>;
    metrics: (serverId: string) => Promise<DashboardMetrics>;
    startLog: (serverId: string) => Promise<void>;
    stopLog: (serverId: string) => Promise<void>;
    onLog: (listener: (payload: { serverId: string; line: string }) => void) => () => void;
  };
  sftp: {
    list: (serverId: string, remotePath: string) => Promise<FileEntry[]>;
    read: (serverId: string, remotePath: string) => Promise<FileReadResult>;
    write: (serverId: string, remotePath: string, content: string) => Promise<void>;
    mkdir: (serverId: string, remotePath: string) => Promise<void>;
    rename: (serverId: string, oldPath: string, newPath: string) => Promise<void>;
    remove: (serverId: string, remotePath: string) => Promise<void>;
    upload: (serverId: string, localPath: string, remotePath: string) => Promise<void>;
    download: (serverId: string, remotePath: string) => Promise<DownloadResult>;
    getPathForFile: (file: File) => string;
  };
  minecraft: {
    plugins: (serverId: string) => Promise<PluginInfo[]>;
    disablePlugin: (serverId: string, remotePath: string) => Promise<void>;
    enablePlugin: (serverId: string, remotePath: string) => Promise<void>;
    properties: (serverId: string) => Promise<PropertiesMap>;
    saveProperties: (serverId: string, values: PropertiesMap) => Promise<void>;
    worlds: (serverId: string) => Promise<FileEntry[]>;
    backups: (serverId: string) => Promise<BackupEntry[]>;
    createBackup: (serverId: string, sourcePath: string) => Promise<BackupEntry>;
    restoreBackup: (serverId: string, backupPath: string, targetPath: string) => Promise<ExecResult>;
    exportServerData: (serverId: string) => Promise<DownloadResult>;
    applyResourcePack: (serverId: string, localPath: string, publicUrl: string, prompt: string, required: boolean) => Promise<ResourcePackApplyResult>;
    setResourcePackEnabled: (serverId: string, enabled: boolean, publicUrl?: string, prompt?: string, required?: boolean) => Promise<void>;
    itemsAdderRealtimeApply: (serverId: string) => Promise<ExecResult>;
    broadcast: (serverId: string, message: string) => Promise<ExecResult>;
    title: (serverId: string, message: string) => Promise<ExecResult>;
    enableRcon: (serverId: string) => Promise<PropertiesMap>;
  };
}
