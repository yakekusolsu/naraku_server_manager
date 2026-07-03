import { Box } from '@mui/material';
import { useEffect, useState } from 'react';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { BackupsPage } from './pages/BackupsPage';
import { ConsolePage } from './pages/ConsolePage';
import { DashboardPage } from './pages/DashboardPage';
import { FileManagerPage } from './pages/FileManagerPage';
import { AnnouncementsPage } from './pages/AnnouncementsPage';
import { PluginConfigPage } from './pages/PluginConfigPage';
import { PluginsPage } from './pages/PluginsPage';
import { PropertiesPage } from './pages/PropertiesPage';
import { ResourcePackPage } from './pages/ResourcePackPage';
import { ServersPage } from './pages/ServersPage';
import { SettingsPage } from './pages/SettingsPage';
import { useAppStore } from './store/useAppStore';

export type PageKey = 'dashboard' | 'console' | 'plugins' | 'files' | 'properties' | 'resourcepacks' | 'announcements' | 'backups' | 'servers' | 'config' | 'settings';

export function App() {
  const [page, setPage] = useState<PageKey>('dashboard');
  const loadProfiles = useAppStore((state) => state.loadProfiles);

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  const renderPage = () => {
    switch (page) {
      case 'console':
        return <ConsolePage />;
      case 'plugins':
        return <PluginsPage />;
      case 'files':
        return <FileManagerPage />;
      case 'properties':
        return <PropertiesPage />;
      case 'resourcepacks':
        return <ResourcePackPage />;
      case 'announcements':
        return <AnnouncementsPage />;
      case 'backups':
        return <BackupsPage />;
      case 'servers':
        return <ServersPage />;
      case 'config':
        return <PluginConfigPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <Box sx={{ height: '100%', display: 'flex', bgcolor: 'background.default' }}>
      <Sidebar page={page} setPage={setPage} />
      <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <TopBar />
        <Box component="main" sx={{ flex: 1, overflow: 'hidden' }}>
          {renderPage()}
        </Box>
      </Box>
    </Box>
  );
}
