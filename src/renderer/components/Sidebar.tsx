import DashboardIcon from '@mui/icons-material/Dashboard';
import DnsIcon from '@mui/icons-material/Dns';
import FolderIcon from '@mui/icons-material/Folder';
import CampaignIcon from '@mui/icons-material/Campaign';
import InventoryIcon from '@mui/icons-material/Inventory';
import PaletteIcon from '@mui/icons-material/Palette';
import SaveIcon from '@mui/icons-material/Save';
import SettingsIcon from '@mui/icons-material/Settings';
import StorageIcon from '@mui/icons-material/Storage';
import TerminalIcon from '@mui/icons-material/Terminal';
import TuneIcon from '@mui/icons-material/Tune';
import { Box, Divider, FormControl, InputLabel, List, ListItemButton, ListItemIcon, ListItemText, MenuItem, Select, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import type { PageKey } from '../App';
import { useI18n } from '../i18n';
import { useAppStore } from '../store/useAppStore';

const pages: Array<{
  key: PageKey;
  labelKey?: 'dashboard' | 'console' | 'plugins' | 'files' | 'properties' | 'resourcePacks' | 'backups' | 'sshProfiles' | 'configEditor' | 'settings';
  label?: { ja: string; en: string };
  icon: ReactNode;
}> = [
  { key: 'dashboard', labelKey: 'dashboard', icon: <DashboardIcon /> },
  { key: 'console', labelKey: 'console', icon: <TerminalIcon /> },
  { key: 'plugins', labelKey: 'plugins', icon: <InventoryIcon /> },
  { key: 'files', labelKey: 'files', icon: <FolderIcon /> },
  { key: 'properties', labelKey: 'properties', icon: <TuneIcon /> },
  { key: 'resourcepacks', labelKey: 'resourcePacks', icon: <PaletteIcon /> },
  { key: 'announcements', label: { ja: 'お知らせ / 再起動', en: 'Announcements / Restart' }, icon: <CampaignIcon /> },
  { key: 'backups', labelKey: 'backups', icon: <SaveIcon /> },
  { key: 'servers', labelKey: 'sshProfiles', icon: <DnsIcon /> },
  { key: 'config', labelKey: 'configEditor', icon: <SettingsIcon /> },
  { key: 'settings', labelKey: 'settings', icon: <SettingsIcon /> }
];

interface SidebarProps {
  page: PageKey;
  setPage: (page: PageKey) => void;
}

export function Sidebar({ page, setPage }: SidebarProps) {
  const { profiles, activeServerId, setActiveServer } = useAppStore();
  const { language, t } = useI18n();

  return (
    <Box sx={{ width: 280, bgcolor: '#0f151a', borderRight: '1px solid #26313a', display: 'flex', flexDirection: 'column' }}>
      <Box sx={{ p: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
          <StorageIcon color="primary" />
          <Box>
            <Typography variant="h6" sx={{ lineHeight: 1.1, fontWeight: 900 }}>
              Naraku
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Server Manager
            </Typography>
          </Box>
        </Box>
      </Box>
      <Box sx={{ px: 2, pb: 2 }}>
        <FormControl fullWidth size="small">
          <InputLabel>{t('server')}</InputLabel>
          <Select value={activeServerId || ''} label={t('server')} onChange={(event) => setActiveServer(event.target.value || null)}>
            {profiles.map((profile) => (
              <MenuItem value={profile.id} key={profile.id}>
                {profile.name}
              </MenuItem>
            ))}
            {!profiles.length && <MenuItem value="">{t('noProfiles')}</MenuItem>}
          </Select>
        </FormControl>
      </Box>
      <Divider />
      <List sx={{ px: 1, py: 1 }}>
        {pages.map((item) => (
          <ListItemButton key={item.key} selected={page === item.key} onClick={() => setPage(item.key)} sx={{ borderRadius: 1, mb: 0.5 }}>
            <ListItemIcon sx={{ minWidth: 40 }}>{item.icon}</ListItemIcon>
            <ListItemText primary={item.label ? item.label[language] : t(item.labelKey ?? 'dashboard')} primaryTypographyProps={{ fontSize: 14, fontWeight: page === item.key ? 800 : 500 }} />
          </ListItemButton>
        ))}
      </List>
      <Box sx={{ mt: 'auto', p: 2, color: 'text.secondary', fontSize: 12 }}>
        {t('realTransport')}
      </Box>
    </Box>
  );
}
