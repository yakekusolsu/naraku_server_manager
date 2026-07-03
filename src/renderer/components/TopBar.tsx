import CircleIcon from '@mui/icons-material/Circle';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PowerSettingsNewIcon from '@mui/icons-material/PowerSettingsNew';
import RefreshIcon from '@mui/icons-material/Refresh';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import StopIcon from '@mui/icons-material/Stop';
import { Alert, Box, Button, Chip, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { nsm } from '../api/client';
import { useI18n } from '../i18n';
import { useAppStore } from '../store/useAppStore';

export function TopBar() {
  const { activeServerId, connection, connect, disconnect, refreshMetrics, error, setError } = useAppStore();
  const { t } = useI18n();
  const connected = connection?.status === 'connected';

  const control = async (action: 'start' | 'stop' | 'restart' | 'kill') => {
    if (!activeServerId) return;
    try {
      await nsm.ssh.control(activeServerId, action);
      await refreshMetrics();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <Box sx={{ borderBottom: '1px solid #26313a', px: 2, py: 1.25, bgcolor: '#111820' }}>
      <Stack direction="row" alignItems="center" spacing={1.25}>
        <Typography variant="subtitle1" sx={{ fontWeight: 900, mr: 1 }}>
          {t('nsmControl')}
        </Typography>
        <Chip
          size="small"
          icon={<CircleIcon sx={{ fontSize: 10 }} />}
          label={connection?.status || t('disconnected')}
          color={connected ? 'primary' : connection?.status === 'error' ? 'error' : 'default'}
          variant={connected ? 'filled' : 'outlined'}
        />
        <Button size="small" startIcon={<PowerSettingsNewIcon />} onClick={connected ? disconnect : connect} disabled={!activeServerId || connection?.status === 'connecting'}>
          {connected ? t('disconnect') : t('connect')}
        </Button>
        <Tooltip title={t('refreshMetrics')}>
          <span>
            <IconButton size="small" onClick={refreshMetrics} disabled={!connected}>
              <RefreshIcon />
            </IconButton>
          </span>
        </Tooltip>
        <Box sx={{ flex: 1 }} />
        <Button size="small" startIcon={<PlayArrowIcon />} onClick={() => control('start')} disabled={!connected}>
          {t('start')}
        </Button>
        <Button size="small" color="warning" startIcon={<StopIcon />} onClick={() => control('stop')} disabled={!connected}>
          {t('stop')}
        </Button>
        <Button size="small" color="secondary" startIcon={<RestartAltIcon />} onClick={() => control('restart')} disabled={!connected}>
          {t('restart')}
        </Button>
        <Button size="small" color="error" onClick={() => control('kill')} disabled={!connected}>
          {t('kill')}
        </Button>
      </Stack>
      {error && (
        <Alert severity="error" onClose={() => setError(null)} sx={{ mt: 1 }}>
          {error}
        </Alert>
      )}
    </Box>
  );
}
