import { app } from 'electron';
import { Client, ConnectConfig, SFTPWrapper } from 'ssh2';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  BackupEntry,
  DashboardMetrics,
  DownloadResult,
  ExecResult,
  FileEntry,
  FileReadResult,
  PluginInfo,
  PropertiesMap,
  ServerProfile
} from '../../shared/types';

type LogHandler = (payload: { serverId: string; line: string }) => void;

interface Connection {
  client: Client;
  profile: ServerProfile;
  connected: boolean;
  logStream?: NodeJS.ReadableStream & { close?: () => void };
}

const q = (value: string) => `'${value.replace(/'/g, `'\\''`)}'`;
const posixJoin = (...parts: string[]) => parts.join('/').replace(/\/+/g, '/');
const textExtensions = new Set(['yml', 'yaml', 'json', 'txt', 'properties', 'log', 'toml', 'conf', 'cfg', 'sk']);

export class SshService {
  private readonly connections = new Map<string, Connection>();
  private logHandler?: LogHandler;

  setLogHandler(handler: LogHandler): void {
    this.logHandler = handler;
  }

  async test(profile: ServerProfile): Promise<ExecResult> {
    const client = await this.openClient(profile);
    try {
      return await this.execOnClient(client, 'echo NSM_CONNECTED && uname -a');
    } finally {
      client.end();
    }
  }

  async connect(profile: ServerProfile): Promise<void> {
    const existing = this.connections.get(profile.id);
    if (existing?.connected) {
      existing.profile = profile;
      return;
    }
    const client = await this.openClient(profile);
    const connection: Connection = { client, profile, connected: true };
    client.on('close', () => {
      connection.connected = false;
      this.connections.delete(profile.id);
    });
    client.on('error', () => {
      connection.connected = false;
      this.connections.delete(profile.id);
    });
    this.connections.set(profile.id, connection);
  }

  disconnect(serverId: string): void {
    const connection = this.connections.get(serverId);
    if (!connection) {
      return;
    }
    connection.logStream?.close?.();
    connection.client.end();
    this.connections.delete(serverId);
  }

  async exec(serverId: string, command: string): Promise<ExecResult> {
    const connection = this.ensure(serverId);
    return this.execWithOptionalSudoPassword(connection, command);
  }

  async control(serverId: string, action: 'start' | 'stop' | 'restart' | 'kill'): Promise<ExecResult> {
    const connection = this.ensure(serverId);
    const commands = {
      start: connection.profile.startCommand,
      stop: connection.profile.stopCommand,
      restart: connection.profile.restartCommand,
      kill: connection.profile.killCommand
    };
    return this.execWithOptionalSudoPassword(connection, commands[action]);
  }

  async metrics(serverId: string): Promise<DashboardMetrics> {
    const connection = this.ensure(serverId);
    const root = q(connection.profile.rootPath);
    const service = q(connection.profile.serviceName);
    const tpsCommand = connection.profile.tpsCommand?.trim();
    const command = [
      `printf 'STATUS='; systemctl is-active ${service} 2>/dev/null || true`,
      `printf '\\nCPU='; top -bn1 | awk '/Cpu\\(s\\)|%Cpu/ {print 100-$8; exit}'`,
      `printf '\\nMEM='; free -m | awk '/Mem:/ {print $3 "/" $2; exit}'`,
      `printf '\\nDISK='; df -P ${root} | awk 'NR==2 {print $5; exit}'`,
      `printf '\\nLOAD='; cut -d' ' -f1-3 /proc/loadavg`,
      `printf '\\nUPTIME='; uptime -p 2>/dev/null || uptime`,
      `printf '\\nMCVERSION='; ls ${root}/paper*.jar ${root}/spigot*.jar ${root}/purpur*.jar ${root}/folia*.jar 2>/dev/null | head -n 1 | sed 's#.*/##'`,
      tpsCommand ? `printf '\\nTPS='; ${tpsCommand}` : `printf '\\nTPS='`,
      `printf '\\nPLAYERS='; grep -Eo 'There are [0-9]+ of a max of [0-9]+ players online' ${root}/logs/latest.log 2>/dev/null | tail -n 1 | sed 's/There are //'`
    ].join('; ');
    const result = await this.exec(serverId, command);
    const values = Object.fromEntries(
      result.stdout
        .split(/\r?\n/)
        .map((line) => line.split('='))
        .filter(([key]) => key)
        .map(([key, ...rest]) => [key, rest.join('=').trim()])
    );
    const [ramUsed, ramTotal] = (values.MEM || '/').split('/').map((value) => Number(value));
    return {
      status: values.STATUS || 'unknown',
      cpuPercent: Number.isFinite(Number(values.CPU)) ? Number(values.CPU) : null,
      ramUsedMb: Number.isFinite(ramUsed) ? ramUsed : null,
      ramTotalMb: Number.isFinite(ramTotal) ? ramTotal : null,
      diskUsedPercent: values.DISK ? Number(values.DISK.replace('%', '')) : null,
      loadAverage: values.LOAD || '',
      tps: values.TPS || null,
      onlinePlayers: values.PLAYERS || null,
      minecraftVersion: values.MCVERSION || null,
      uptime: values.UPTIME || '',
      sampledAt: Date.now()
    };
  }

  async startLog(serverId: string): Promise<void> {
    const connection = this.ensure(serverId);
    await this.stopLog(serverId);
    const stream = await this.execStream(connection.client, `tail -n 300 -F ${q(connection.profile.logPath)}`);
    connection.logStream = stream;
    let buffer = '';
    stream.on('data', (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';
      for (const line of lines) {
        this.logHandler?.({ serverId, line });
      }
    });
    stream.stderr?.on('data', (chunk: Buffer) => {
      this.logHandler?.({ serverId, line: chunk.toString('utf8').trimEnd() });
    });
  }

  async stopLog(serverId: string): Promise<void> {
    const connection = this.connections.get(serverId);
    connection?.logStream?.close?.();
    if (connection) {
      connection.logStream = undefined;
    }
  }

  async list(serverId: string, remotePath: string): Promise<FileEntry[]> {
    return this.withSftp(serverId, (sftp) => new Promise((resolve, reject) => {
      sftp.readdir(remotePath, (error, entries) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(
          entries
            .filter((entry) => entry.filename !== '.' && entry.filename !== '..')
            .map((entry): FileEntry => {
              const type: FileEntry['type'] = entry.longname.startsWith('d') ? 'directory' : entry.longname.startsWith('l') ? 'symlink' : entry.longname.startsWith('-') ? 'file' : 'other';
              return {
                name: entry.filename,
                path: posixJoin(remotePath, entry.filename),
                type,
                size: entry.attrs.size,
                modifiedAt: entry.attrs.mtime * 1000,
                permissions: entry.longname.slice(0, 10)
              };
            })
            .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'directory' ? -1 : 1))
        );
      });
    }));
  }

  async read(serverId: string, remotePath: string): Promise<FileReadResult> {
    const ext = remotePath.split('.').pop()?.toLowerCase() || '';
    if (!textExtensions.has(ext)) {
      throw new Error(`Unsupported editable file type: .${ext}`);
    }
    const buffer = await this.withSftp(serverId, (sftp) => new Promise<Buffer>((resolve, reject) => {
      sftp.readFile(remotePath, (error, data) => (error ? reject(error) : resolve(data)));
    }));
    return { path: remotePath, content: buffer.toString('utf8'), encoding: 'utf8' };
  }

  async write(serverId: string, remotePath: string, content: string): Promise<void> {
    await this.withSftp(serverId, (sftp) => new Promise<void>((resolve, reject) => {
      sftp.writeFile(remotePath, Buffer.from(content, 'utf8'), (error) => (error ? reject(error) : resolve()));
    }));
  }

  async mkdir(serverId: string, remotePath: string): Promise<void> {
    await this.withSftp(serverId, (sftp) => new Promise<void>((resolve, reject) => sftp.mkdir(remotePath, (error) => (error ? reject(error) : resolve()))));
  }

  async rename(serverId: string, oldPath: string, newPath: string): Promise<void> {
    await this.withSftp(serverId, (sftp) => new Promise<void>((resolve, reject) => sftp.rename(oldPath, newPath, (error) => (error ? reject(error) : resolve()))));
  }

  async remove(serverId: string, remotePath: string): Promise<void> {
    const entries = await this.list(serverId, path.posix.dirname(remotePath));
    const target = entries.find((entry) => entry.path === remotePath);
    await this.withSftp(serverId, (sftp) => new Promise<void>((resolve, reject) => {
      const cb = (error?: Error | null) => (error ? reject(error) : resolve());
      if (target?.type === 'directory') {
        sftp.rmdir(remotePath, cb);
      } else {
        sftp.unlink(remotePath, cb);
      }
    }));
  }

  async upload(serverId: string, localPath: string, remotePath: string): Promise<void> {
    await this.withSftp(serverId, (sftp) => new Promise<void>((resolve, reject) => sftp.fastPut(localPath, remotePath, (error) => (error ? reject(error) : resolve()))));
  }

  async download(serverId: string, remotePath: string): Promise<DownloadResult> {
    const parent = path.posix.dirname(remotePath);
    const name = path.posix.basename(remotePath);
    const entry = (await this.list(serverId, parent)).find((item) => item.path === remotePath);
    let sourcePath = remotePath;
    let localPath = path.join(app.getPath('downloads'), name);
    if (entry?.type === 'directory') {
      const archiveName = `${name}-${new Date().toISOString().replace(/[:.]/g, '-')}.tar.gz`;
      sourcePath = `/tmp/${archiveName}`;
      localPath = path.join(app.getPath('downloads'), archiveName);
      await this.exec(serverId, `tar -czf ${q(sourcePath)} -C ${q(parent)} ${q(name)}`);
    }
    await this.withSftp(serverId, (sftp) => new Promise<void>((resolve, reject) => sftp.fastGet(sourcePath, localPath, (error) => (error ? reject(error) : resolve()))));
    if (sourcePath !== remotePath) {
      await this.exec(serverId, `rm -f ${q(sourcePath)}`);
    }
    return { localPath };
  }

  async plugins(serverId: string): Promise<PluginInfo[]> {
    const connection = this.ensure(serverId);
    const pluginDir = posixJoin(connection.profile.rootPath, 'plugins');
    const files = await this.list(serverId, pluginDir);
    const jars = files.filter((file) => file.type === 'file' && /\.jar(\.disabled)?$/i.test(file.name));
    const infos: PluginInfo[] = [];
    for (const file of jars) {
      const yml = await this.exec(serverId, `unzip -p ${q(file.path)} plugin.yml 2>/dev/null || unzip -p ${q(file.path)} paper-plugin.yml 2>/dev/null || true`);
      const name = yml.stdout.match(/^name:\s*['"]?(.+?)['"]?\s*$/im)?.[1] || file.name.replace(/\.jar(\.disabled)?$/i, '');
      const version = yml.stdout.match(/^version:\s*['"]?(.+?)['"]?\s*$/im)?.[1] || '';
      infos.push({
        name,
        fileName: file.name,
        remotePath: file.path,
        version,
        size: file.size,
        modifiedAt: file.modifiedAt,
        enabled: !file.name.endsWith('.disabled')
      });
    }
    return infos.sort((a, b) => a.name.localeCompare(b.name));
  }

  async disablePlugin(serverId: string, remotePath: string): Promise<void> {
    if (remotePath.endsWith('.disabled')) {
      return;
    }
    await this.rename(serverId, remotePath, `${remotePath}.disabled`);
  }

  async enablePlugin(serverId: string, remotePath: string): Promise<void> {
    if (!remotePath.endsWith('.disabled')) {
      return;
    }
    await this.rename(serverId, remotePath, remotePath.replace(/\.disabled$/i, ''));
  }

  async properties(serverId: string): Promise<PropertiesMap> {
    const connection = this.ensure(serverId);
    const file = await this.read(serverId, posixJoin(connection.profile.rootPath, 'server.properties'));
    const values: PropertiesMap = {};
    for (const line of file.content.split(/\r?\n/)) {
      if (!line || line.trim().startsWith('#') || !line.includes('=')) {
        continue;
      }
      const [key, ...rest] = line.split('=');
      values[key.trim()] = rest.join('=').trim();
    }
    return values;
  }

  async saveProperties(serverId: string, values: PropertiesMap): Promise<void> {
    const connection = this.ensure(serverId);
    const remotePath = posixJoin(connection.profile.rootPath, 'server.properties');
    const current = await this.read(serverId, remotePath);
    const next = current.content
      .split(/\r?\n/)
      .map((line) => {
        if (!line || line.trim().startsWith('#') || !line.includes('=')) {
          return line;
        }
        const key = line.split('=')[0].trim();
        return Object.prototype.hasOwnProperty.call(values, key) ? `${key}=${values[key]}` : line;
      })
      .join('\n');
    const missing = Object.entries(values)
      .filter(([key]) => !new RegExp(`^${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}=`, 'm').test(next))
      .map(([key, value]) => `${key}=${value}`);
    await this.write(serverId, remotePath, [next, ...missing].join('\n'));
  }

  async worlds(serverId: string): Promise<FileEntry[]> {
    const connection = this.ensure(serverId);
    const entries = await this.list(serverId, connection.profile.rootPath);
    return entries.filter((entry) => entry.type === 'directory' && /^(world|world_nether|world_the_end|.+_nether|.+_the_end)$/i.test(entry.name));
  }

  async backups(serverId: string): Promise<BackupEntry[]> {
    const connection = this.ensure(serverId);
    const backupDir = posixJoin(connection.profile.rootPath, 'nsm-backups');
    try {
      const entries = await this.list(serverId, backupDir);
      return entries
        .filter((entry) => entry.type === 'file' && entry.name.endsWith('.tar.gz'))
        .map((entry) => ({ name: entry.name, path: entry.path, size: entry.size, modifiedAt: entry.modifiedAt }));
    } catch {
      return [];
    }
  }

  async createBackup(serverId: string, sourcePath: string): Promise<BackupEntry> {
    const connection = this.ensure(serverId);
    const backupDir = posixJoin(connection.profile.rootPath, 'nsm-backups');
    const name = `${path.posix.basename(sourcePath)}-${new Date().toISOString().replace(/[:.]/g, '-')}.tar.gz`;
    const target = posixJoin(backupDir, name);
    await this.exec(serverId, `mkdir -p ${q(backupDir)} && tar -czf ${q(target)} -C ${q(path.posix.dirname(sourcePath))} ${q(path.posix.basename(sourcePath))}`);
    const entries = await this.backups(serverId);
    return entries.find((entry) => entry.path === target) || { name, path: target, size: 0, modifiedAt: Date.now() };
  }

  async restoreBackup(serverId: string, backupPath: string, targetPath: string): Promise<ExecResult> {
    return this.exec(serverId, `tar -xzf ${q(backupPath)} -C ${q(path.posix.dirname(targetPath))}`);
  }

  async exportServerData(serverId: string): Promise<DownloadResult> {
    const connection = this.ensure(serverId);
    const rootPath = connection.profile.rootPath.replace(/\/+$/, '') || '/';
    const parent = path.posix.dirname(rootPath);
    const rootName = path.posix.basename(rootPath) || 'minecraft-server';
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const archiveName = `nsm-full-export-${rootName}-${stamp}.tar.gz`;
    const remoteArchive = `/tmp/${archiveName}`;
    const localPath = path.join(app.getPath('downloads'), archiveName);

    await this.exec(serverId, `tar -czf ${q(remoteArchive)} -C ${q(parent)} ${q(rootName)}`);
    try {
      await this.withSftp(serverId, (sftp) => new Promise<void>((resolve, reject) => sftp.fastGet(remoteArchive, localPath, (error) => (error ? reject(error) : resolve()))));
      return { localPath };
    } finally {
      await this.exec(serverId, `rm -f ${q(remoteArchive)}`).catch(() => undefined);
    }
  }

  async applyResourcePack(serverId: string, localPath: string, publicUrl: string, prompt: string, required: boolean): Promise<{ fileName: string; remotePath: string; publicUrl: string; sha1: string }> {
    if (!localPath.toLowerCase().endsWith('.zip')) {
      throw new Error('Resource pack must be a .zip file.');
    }
    if (!/^https?:\/\//i.test(publicUrl)) {
      throw new Error('Resource pack URL must start with http:// or https://.');
    }
    const connection = this.ensure(serverId);
    const fileName = path.basename(localPath);
    const buffer = await fs.readFile(localPath);
    const sha1 = crypto.createHash('sha1').update(buffer).digest('hex');
    const packDir = posixJoin(connection.profile.rootPath, 'resourcepacks');
    const remotePath = posixJoin(packDir, fileName);
    await this.exec(serverId, `mkdir -p ${q(packDir)}`);
    await this.upload(serverId, localPath, remotePath);
    await this.saveProperties(serverId, {
      'resource-pack': publicUrl,
      'resource-pack-sha1': sha1,
      'resource-pack-prompt': prompt,
      'require-resource-pack': String(required)
    });
    return { fileName, remotePath, publicUrl, sha1 };
  }

  async setResourcePackEnabled(serverId: string, enabled: boolean, publicUrl = '', prompt = '', required = false): Promise<void> {
    if (enabled) {
      if (!/^https?:\/\//i.test(publicUrl)) {
        throw new Error('Resource pack URL must start with http:// or https://.');
      }
      await this.saveProperties(serverId, {
        'resource-pack': publicUrl,
        'resource-pack-prompt': prompt,
        'require-resource-pack': String(required)
      });
      return;
    }
    await this.saveProperties(serverId, {
      'resource-pack': '',
      'resource-pack-sha1': '',
      'resource-pack-prompt': '',
      'require-resource-pack': 'false'
    });
  }

  async itemsAdderRealtimeApply(serverId: string): Promise<ExecResult> {
    const installed = (await this.plugins(serverId)).some((plugin) => plugin.name.toLowerCase() === 'itemsadder' || plugin.fileName.toLowerCase().includes('itemsadder'));
    if (!installed) {
      throw new Error('ItemsAdder was not found in the plugins folder.');
    }
    return this.rconCommand(serverId, 'iazip');
  }

  async broadcast(serverId: string, message: string): Promise<ExecResult> {
    const trimmed = message.trim();
    if (!trimmed) {
      throw new Error('Broadcast message is empty.');
    }
    return this.rconCommand(serverId, `tellraw @a ${JSON.stringify(this.toTellraw(trimmed))}`);
  }

  async title(serverId: string, message: string): Promise<ExecResult> {
    const trimmed = message.trim();
    if (!trimmed) {
      throw new Error('Title message is empty.');
    }
    await this.rconCommand(serverId, 'title @a times 10 80 20');
    return this.rconCommand(serverId, `title @a title ${JSON.stringify(this.toTellraw(trimmed))}`);
  }

  async enableRcon(serverId: string): Promise<PropertiesMap> {
    const current = await this.properties(serverId);
    const password = current['rcon.password'] || crypto.randomBytes(18).toString('base64url');
    const port = current['rcon.port'] || '25575';
    const next = {
      'enable-rcon': 'true',
      'rcon.password': password,
      'rcon.port': port
    };
    await this.saveProperties(serverId, next);
    return { ...current, ...next };
  }

  private ensure(serverId: string): Connection {
    const connection = this.connections.get(serverId);
    if (!connection?.connected) {
      throw new Error('SSH is not connected. Connect to the server first.');
    }
    return connection;
  }

  private async sftp(serverId: string): Promise<SFTPWrapper> {
    const connection = this.ensure(serverId);
    return new Promise((resolve, reject) => connection.client.sftp((error, sftp) => (error ? reject(error) : resolve(sftp))));
  }

  private execWithOptionalSudoPassword(connection: Connection, command: string): Promise<ExecResult> {
    if (connection.profile.sudoPassword && /^\s*sudo(\s|$)/.test(command) && !/^\s*sudo\s+-S(\s|$)/.test(command)) {
      return this.execOnClient(connection.client, command.replace(/^\s*sudo(\s|$)/, "sudo -S -p '' "), `${connection.profile.sudoPassword}\n`);
    }
    return this.execOnClient(connection.client, command);
  }

  private async withSftp<T>(serverId: string, work: (sftp: SFTPWrapper) => Promise<T>): Promise<T> {
    const sftp = await this.sftp(serverId);
    try {
      return await work(sftp);
    } finally {
      sftp.end();
    }
  }

  private async rconCommand(serverId: string, command: string): Promise<ExecResult> {
    const connection = this.ensure(serverId);
    const properties = await this.properties(serverId);
    if (properties['enable-rcon'] !== 'true') {
      throw new Error('RCON is disabled. Set enable-rcon=true and rcon.password in server.properties, then restart the Minecraft server.');
    }
    const password = properties['rcon.password'];
    if (!password) {
      throw new Error('rcon.password is empty in server.properties.');
    }
    const port = Number(properties['rcon.port'] || 25575);
    const stream = await new Promise<any>((resolve, reject) => {
      connection.client.forwardOut('127.0.0.1', 0, '127.0.0.1', port, (error, channel) => (error ? reject(error) : resolve(channel)));
    });
    try {
      const login = await this.rconRequest(stream, 3, password);
      if (login.requestId === -1) {
        throw new Error('RCON authentication failed. Check rcon.password in server.properties.');
      }
      const response = await this.rconRequest(stream, 2, command);
      return { code: 0, stdout: response.body, stderr: '' };
    } finally {
      stream.end();
    }
  }

  private toTellraw(message: string): Array<Record<string, unknown>> {
    const colors: Record<string, string> = {
      '0': 'black',
      '1': 'dark_blue',
      '2': 'dark_green',
      '3': 'dark_aqua',
      '4': 'dark_red',
      '5': 'dark_purple',
      '6': 'gold',
      '7': 'gray',
      '8': 'dark_gray',
      '9': 'blue',
      a: 'green',
      b: 'aqua',
      c: 'red',
      d: 'light_purple',
      e: 'yellow',
      f: 'white'
    };
    const state: Record<string, unknown> = { color: 'white' };
    const parts: Array<Record<string, unknown>> = [{ text: '' }];
    let current = '';

    const flush = () => {
      if (!current) return;
      parts.push({ text: current, ...state });
      current = '';
    };

    for (let i = 0; i < message.length; i += 1) {
      const char = message[i];
      const next = message[i + 1]?.toLowerCase();
      if ((char === '&' || char === 'ﾂｧ') && next) {
        if (colors[next]) {
          flush();
          Object.keys(state).forEach((key) => delete state[key]);
          state.color = colors[next];
          i += 1;
          continue;
        }
        if (next === 'l') {
          flush();
          state.bold = true;
          i += 1;
          continue;
        }
        if (next === 'o') {
          flush();
          state.italic = true;
          i += 1;
          continue;
        }
        if (next === 'n') {
          flush();
          state.underlined = true;
          i += 1;
          continue;
        }
        if (next === 'm') {
          flush();
          state.strikethrough = true;
          i += 1;
          continue;
        }
        if (next === 'k') {
          flush();
          state.obfuscated = true;
          i += 1;
          continue;
        }
        if (next === 'r') {
          flush();
          Object.keys(state).forEach((key) => delete state[key]);
          state.color = 'white';
          i += 1;
          continue;
        }
      }
      current += char;
    }
    flush();
    return parts;
  }

  private rconRequest(stream: any, type: number, body: string): Promise<{ requestId: number; type: number; body: string }> {
    const requestId = Math.floor(Math.random() * 2147483647);
    const bodyBuffer = Buffer.from(body, 'utf8');
    const packet = Buffer.alloc(14 + bodyBuffer.length);
    packet.writeInt32LE(10 + bodyBuffer.length, 0);
    packet.writeInt32LE(requestId, 4);
    packet.writeInt32LE(type, 8);
    bodyBuffer.copy(packet, 12);
    packet.writeInt16LE(0, 12 + bodyBuffer.length);

    return new Promise((resolve, reject) => {
      let buffer = Buffer.alloc(0);
      const cleanup = () => {
        stream.off('data', onData);
        stream.off('error', onError);
      };
      const onError = (error: Error) => {
        cleanup();
        reject(error);
      };
      const onData = (chunk: Buffer) => {
        buffer = Buffer.concat([buffer, chunk]);
        if (buffer.length < 4) return;
        const length = buffer.readInt32LE(0);
        if (buffer.length < length + 4) return;
        const requestId = buffer.readInt32LE(4);
        const responseType = buffer.readInt32LE(8);
        const responseBody = buffer.subarray(12, 4 + length - 2).toString('utf8');
        cleanup();
        resolve({ requestId, type: responseType, body: responseBody });
      };
      stream.on('data', onData);
      stream.on('error', onError);
      stream.write(packet);
    });
  }

  private async openClient(profile: ServerProfile): Promise<Client> {
    const config: ConnectConfig = {
      host: profile.host,
      port: Number(profile.port || 22),
      username: profile.username,
      readyTimeout: 15000,
      keepaliveInterval: 15000
    };
    if (profile.authType === 'password') {
      config.password = profile.password;
    } else {
      if (!profile.privateKeyPath) {
        throw new Error('Private key path is required.');
      }
      try {
        config.privateKey = await fs.readFile(profile.privateKeyPath, 'utf8');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
          throw new Error(`Private key file was not found: ${profile.privateKeyPath}. If you want to use a password, change Auth type to Password.`);
        }
        throw error;
      }
      if (profile.passphrase) {
        config.passphrase = profile.passphrase;
      }
    }
    return new Promise((resolve, reject) => {
      const client = new Client();
      // Keep a permanent error listener so late ssh2/socket errors cannot crash
      // the Electron main process after a handshake failure or disconnect.
      client.on('error', () => undefined);

      let settled = false;
      const cleanup = () => {
        client.off('ready', onReady);
        client.off('error', onError);
        client.off('close', onClose);
        client.off('end', onEnd);
      };
      const fail = (error: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        client.end();
        reject(error);
      };
      const onReady = () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(client);
      };
      const onError = (error: Error) => fail(error);
      const onClose = () => fail(new Error('SSH connection was closed before authentication. Check host, port, firewall, and whether SSH is running.'));
      const onEnd = () => fail(new Error('SSH connection ended before authentication. Check host, port, firewall, and whether SSH is running.'));

      client.once('ready', onReady);
      client.once('error', onError);
      client.once('close', onClose);
      client.once('end', onEnd);
      try {
        client.connect(config);
      } catch (error) {
        fail(error as Error);
      }
    });
  }

  private execOnClient(client: Client, command: string, stdin?: string): Promise<ExecResult> {
    return new Promise((resolve, reject) => {
      client.exec(command, { pty: false }, (error, stream) => {
        if (error) {
          reject(error);
          return;
        }
        let stdout = '';
        let stderr = '';
        stream.on('data', (chunk: Buffer) => {
          stdout += chunk.toString('utf8');
        });
        stream.stderr.on('data', (chunk: Buffer) => {
          stderr += chunk.toString('utf8');
        });
        stream.on('close', (code: number | null) => {
          resolve({ code, stdout, stderr });
        });
        if (stdin) {
          stream.write(stdin);
          stream.end();
        }
      });
    });
  }

  private execStream(client: Client, command: string): Promise<NodeJS.ReadableStream & { stderr?: NodeJS.ReadableStream; close?: () => void }> {
    return new Promise((resolve, reject) => {
      client.exec(command, { pty: false }, (error, stream) => (error ? reject(error) : resolve(stream)));
    });
  }
}


