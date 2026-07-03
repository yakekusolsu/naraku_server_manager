import { app, safeStorage } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import type { DownloadResult, SafeServerProfile, ServerProfile } from '../../shared/types';

const DEFAULT_COMMANDS = {
  rootPath: '/opt/minecraft',
  serviceName: 'minecraft',
  startCommand: 'sudo systemctl start minecraft',
  stopCommand: 'sudo systemctl stop minecraft',
  restartCommand: 'sudo systemctl restart minecraft',
  killCommand: 'sudo systemctl kill minecraft',
  logPath: '/opt/minecraft/logs/latest.log'
};

export class ProfileStore {
  private readonly filePath: string;

  constructor() {
    this.filePath = path.join(app.getPath('userData'), 'profiles.safe');
  }

  async list(): Promise<ServerProfile[]> {
    try {
      const encrypted = await fs.readFile(this.filePath);
      const plain = this.decrypt(encrypted);
      const parsed = JSON.parse(plain) as ServerProfile[];
      return parsed.map((profile) => this.withDefaults(profile));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return [];
      }
      throw error;
    }
  }

  async listSafe(): Promise<SafeServerProfile[]> {
    const profiles = await this.list();
    return profiles.map((profile) => this.toSafe(profile));
  }

  async save(input: ServerProfile): Promise<SafeServerProfile[]> {
    const profiles = await this.list();
    const existing = profiles.find((item) => item.id === input.id);
    const profile = this.withDefaults({
      ...input,
      password: input.password || existing?.password,
      passphrase: input.passphrase || existing?.passphrase,
      sudoPassword: input.sudoPassword || existing?.sudoPassword,
      id: input.id || crypto.randomUUID(),
      port: Number(input.port || 22)
    });
    const next = profiles.filter((item) => item.id !== profile.id);
    next.push(profile);
    await this.write(next);
    return next.map((item) => this.toSafe(item));
  }

  async remove(id: string): Promise<SafeServerProfile[]> {
    const next = (await this.list()).filter((profile) => profile.id !== id);
    await this.write(next);
    return next.map((profile) => this.toSafe(profile));
  }

  async exportSettings(): Promise<DownloadResult> {
    const profiles = await this.list();
    const exportedAt = new Date().toISOString();
    const fileName = `nsm-ssh-settings-${exportedAt.replace(/[:.]/g, '-')}.json`;
    const localPath = path.join(app.getPath('downloads'), fileName);
    const payload = {
      app: 'Naraku Server Manager',
      version: app.getVersion(),
      exportedAt,
      credentialPolicy: 'Passwords, sudo passwords and private key passphrases are not exported. Re-enter them on the destination PC.',
      profiles: profiles.map(({ password, passphrase, sudoPassword, ...profile }) => ({
        ...profile,
        credentials: {
          passwordConfigured: Boolean(password),
          passphraseConfigured: Boolean(passphrase),
          sudoPasswordConfigured: Boolean(sudoPassword)
        }
      }))
    };
    await fs.writeFile(localPath, JSON.stringify(payload, null, 2), 'utf8');
    return { localPath };
  }

  async importSettings(localPath: string): Promise<SafeServerProfile[]> {
    const content = await fs.readFile(localPath, 'utf8');
    const payload = JSON.parse(content) as { profiles?: Array<Partial<ServerProfile>> };
    if (!Array.isArray(payload.profiles)) {
      throw new Error('Invalid NSM settings file: profiles array was not found.');
    }

    const current = await this.list();
    const byId = new Map(current.map((profile) => [profile.id, profile]));
    for (const imported of payload.profiles) {
      const id = typeof imported.id === 'string' && imported.id ? imported.id : crypto.randomUUID();
      const existing = byId.get(id);
      const authType = imported.authType === 'privateKey' ? 'privateKey' : 'password';
      const profile = this.withDefaults({
        id,
        name: String(imported.name || imported.host || 'Imported server'),
        host: String(imported.host || ''),
        port: Number(imported.port || 22),
        username: String(imported.username || ''),
        authType,
        privateKeyPath: typeof imported.privateKeyPath === 'string' ? imported.privateKeyPath : '',
        rootPath: String(imported.rootPath || DEFAULT_COMMANDS.rootPath),
        serviceName: String(imported.serviceName || DEFAULT_COMMANDS.serviceName),
        startCommand: String(imported.startCommand || ''),
        stopCommand: String(imported.stopCommand || ''),
        restartCommand: String(imported.restartCommand || ''),
        killCommand: String(imported.killCommand || ''),
        logPath: String(imported.logPath || ''),
        tpsCommand: typeof imported.tpsCommand === 'string' ? imported.tpsCommand : '',
        password: existing?.password,
        passphrase: existing?.passphrase,
        sudoPassword: existing?.sudoPassword
      });
      byId.set(id, profile);
    }

    const next = Array.from(byId.values());
    await this.write(next);
    return next.map((profile) => this.toSafe(profile));
  }

  async get(id: string): Promise<ServerProfile> {
    const profile = (await this.list()).find((item) => item.id === id);
    if (!profile) {
      throw new Error(`Server profile not found: ${id}`);
    }
    return profile;
  }

  private async write(profiles: ServerProfile[]): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.writeFile(this.filePath, this.encrypt(JSON.stringify(profiles, null, 2)));
  }

  private encrypt(value: string): Buffer {
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('OS encryption is not available. SSH credentials were not saved.');
    }
    return safeStorage.encryptString(value);
  }

  private decrypt(value: Buffer): string {
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('OS encryption is not available. SSH credentials cannot be read.');
    }
    return safeStorage.decryptString(value);
  }

  private withDefaults(profile: ServerProfile): ServerProfile {
    const serviceName = profile.serviceName || DEFAULT_COMMANDS.serviceName;
    const rootPath = profile.rootPath || DEFAULT_COMMANDS.rootPath;
    return {
      ...profile,
      port: Number(profile.port || 22),
      rootPath,
      serviceName,
      startCommand: profile.startCommand || `sudo systemctl start ${serviceName}`,
      stopCommand: profile.stopCommand || `sudo systemctl stop ${serviceName}`,
      restartCommand: profile.restartCommand || `sudo systemctl restart ${serviceName}`,
      killCommand: profile.killCommand || `sudo systemctl kill ${serviceName}`,
      logPath: profile.logPath || `${rootPath}/logs/latest.log`
    };
  }

  private toSafe(profile: ServerProfile): SafeServerProfile {
    const { password, passphrase, sudoPassword, ...safe } = profile;
    return {
      ...safe,
      hasPassword: Boolean(password),
      hasPassphrase: Boolean(passphrase),
      hasSudoPassword: Boolean(sudoPassword)
    };
  }
}
