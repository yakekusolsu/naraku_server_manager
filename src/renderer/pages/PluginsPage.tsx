import DeleteIcon from '@mui/icons-material/Delete';
import DownloadIcon from '@mui/icons-material/Download';
import PowerSettingsNewIcon from '@mui/icons-material/PowerSettingsNew';
import RefreshIcon from '@mui/icons-material/Refresh';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { Box, Button, Chip, IconButton, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Tooltip, Typography } from '@mui/material';
import type { DragEvent } from 'react';
import { useEffect, useMemo, useState } from 'react';
import type { PluginInfo } from '../../shared/types';
import { formatBytes, nsm, remoteJoin } from '../api/client';
import { useI18n } from '../i18n';
import { useAppStore } from '../store/useAppStore';

export function PluginsPage() {
  const { activeServerId, profiles, connection, setError } = useAppStore();
  const { t } = useI18n();
  const [plugins, setPlugins] = useState<PluginInfo[]>([]);
  const [dragging, setDragging] = useState(false);
  const connected = connection?.status === 'connected' && activeServerId;
  const active = useMemo(() => profiles.find((profile) => profile.id === activeServerId), [profiles, activeServerId]);
  const pluginDir = active ? remoteJoin(active.rootPath, 'plugins') : '/plugins';

  const refresh = async () => {
    if (!activeServerId) return;
    try {
      setPlugins(await nsm.minecraft.plugins(activeServerId));
    } catch (error) {
      setError((error as Error).message);
    }
  };

  useEffect(() => {
    if (connected) void refresh();
  }, [connected, activeServerId]);

  const uploadFiles = async (files: FileList) => {
    if (!activeServerId) return;
    for (const file of Array.from(files).filter((item) => item.name.endsWith('.jar'))) {
      const localPath = nsm.sftp.getPathForFile(file);
      await nsm.sftp.upload(activeServerId, localPath, remoteJoin(pluginDir, file.name));
    }
    await refresh();
  };

  const onDrop = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    try {
      await uploadFiles(event.dataTransfer.files);
    } catch (error) {
      setError((error as Error).message);
    }
  };

  const remove = async (remotePath: string) => {
    if (!activeServerId || !window.confirm(t('deletePluginConfirm'))) return;
    await nsm.sftp.remove(activeServerId, remotePath);
    await refresh();
  };

  const toggle = async (plugin: PluginInfo) => {
    if (!activeServerId) return;
    if (plugin.enabled) {
      await nsm.minecraft.disablePlugin(activeServerId, plugin.remotePath);
    } else {
      await nsm.minecraft.enablePlugin(activeServerId, plugin.remotePath);
    }
    await refresh();
  };

  return (
    <Box
      sx={{ height: '100%', p: 2, overflow: 'auto' }}
      className={dragging ? 'drop-target' : ''}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
        <Typography variant="h5" sx={{ fontWeight: 900 }}>
          {t('pluginManager')}
        </Typography>
        <Chip size="small" label={pluginDir} variant="outlined" />
        <Button sx={{ ml: 'auto' }} startIcon={<RefreshIcon />} onClick={refresh} disabled={!connected}>
          {t('refresh')}
        </Button>
        <Button component="label" startIcon={<UploadFileIcon />} disabled={!connected}>
          {t('upload')}
          <input hidden multiple type="file" accept=".jar" onChange={(event) => event.target.files && void uploadFiles(event.target.files)} />
        </Button>
      </Stack>
      <Paper sx={{ border: '1px solid #26313a', overflow: 'hidden' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>{t('plugin')}</TableCell>
              <TableCell>{t('version')}</TableCell>
              <TableCell>{t('file')}</TableCell>
              <TableCell>{t('size')}</TableCell>
              <TableCell>{t('modified')}</TableCell>
              <TableCell>{t('status')}</TableCell>
              <TableCell align="right">{t('actions')}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {plugins.map((plugin) => (
              <TableRow key={plugin.remotePath} hover>
                <TableCell sx={{ fontWeight: 800 }}>{plugin.name}</TableCell>
                <TableCell>{plugin.version || t('notDeclared')}</TableCell>
                <TableCell>{plugin.fileName}</TableCell>
                <TableCell>{formatBytes(plugin.size)}</TableCell>
                <TableCell>{new Date(plugin.modifiedAt).toLocaleString()}</TableCell>
                <TableCell>
                  <Chip size="small" color={plugin.enabled ? 'primary' : 'default'} label={plugin.enabled ? t('enabled') : t('disabled')} />
                </TableCell>
                <TableCell align="right">
                  <Tooltip title={plugin.enabled ? t('disable') : t('enable')}>
                    <IconButton size="small" onClick={() => void toggle(plugin)}>
                      <PowerSettingsNewIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title={t('download')}>
                    <IconButton size="small" onClick={() => activeServerId && void nsm.sftp.download(activeServerId, plugin.remotePath)}>
                      <DownloadIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title={t('delete')}>
                    <IconButton size="small" color="error" onClick={() => void remove(plugin.remotePath)}>
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!plugins.length && <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>{t('dropJarHint')}</Box>}
      </Paper>
    </Box>
  );
}
