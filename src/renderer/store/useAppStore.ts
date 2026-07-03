import { create } from 'zustand';
import type { ConnectionState, DashboardMetrics, SafeServerProfile } from '../../shared/types';
import { nsm } from '../api/client';

interface AppState {
  language: 'ja' | 'en';
  profiles: SafeServerProfile[];
  activeServerId: string | null;
  connection: ConnectionState | null;
  metrics: DashboardMetrics | null;
  fileManagerInitialPath: string;
  fileManagerPaths: Record<string, string>;
  loading: boolean;
  error: string | null;
  loadProfiles: () => Promise<void>;
  setActiveServer: (id: string | null) => void;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  refreshMetrics: () => Promise<void>;
  setError: (message: string | null) => void;
  setLanguage: (language: 'ja' | 'en') => void;
  setFileManagerInitialPath: (path: string) => void;
  setFileManagerPath: (serverId: string, path: string) => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  language: (localStorage.getItem('nsm-language') as 'ja' | 'en' | null) || 'ja',
  fileManagerInitialPath: localStorage.getItem('nsm-file-manager-initial-path') || '',
  fileManagerPaths: {},
  profiles: [],
  activeServerId: null,
  connection: null,
  metrics: null,
  loading: false,
  error: null,
  async loadProfiles() {
    set({ loading: true, error: null });
    try {
      const profiles = await nsm.profiles.list();
      set((state) => ({
        profiles,
        activeServerId: state.activeServerId && profiles.some((profile) => profile.id === state.activeServerId) ? state.activeServerId : profiles[0]?.id || null
      }));
    } catch (error) {
      set({ error: (error as Error).message });
    } finally {
      set({ loading: false });
    }
  },
  setActiveServer(id) {
    set({ activeServerId: id, metrics: null, connection: id ? { serverId: id, status: 'disconnected' } : null });
  },
  async connect() {
    const serverId = get().activeServerId;
    if (!serverId) return;
    set({ connection: { serverId, status: 'connecting' }, error: null });
    try {
      const connection = await nsm.ssh.connect(serverId);
      set({ connection });
      await get().refreshMetrics();
    } catch (error) {
      set({ connection: { serverId, status: 'error', message: (error as Error).message }, error: (error as Error).message });
    }
  },
  async disconnect() {
    const serverId = get().activeServerId;
    if (!serverId) return;
    await nsm.ssh.stopLog(serverId).catch(() => undefined);
    const connection = await nsm.ssh.disconnect(serverId);
    set({ connection, metrics: null });
  },
  async refreshMetrics() {
    const serverId = get().activeServerId;
    if (!serverId) return;
    try {
      const metrics = await nsm.ssh.metrics(serverId);
      set({ metrics });
    } catch (error) {
      set({ error: (error as Error).message });
    }
  },
  setError(message) {
    set({ error: message });
  },
  setLanguage(language) {
    localStorage.setItem('nsm-language', language);
    set({ language });
  },
  setFileManagerInitialPath(path) {
    localStorage.setItem('nsm-file-manager-initial-path', path);
    set({ fileManagerInitialPath: path });
  },
  setFileManagerPath(serverId, path) {
    set((state) => ({ fileManagerPaths: { ...state.fileManagerPaths, [serverId]: path } }));
  }
}));
