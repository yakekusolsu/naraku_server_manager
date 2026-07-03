import BackupIcon from '@mui/icons-material/Backup';
import DownloadIcon from '@mui/icons-material/Download';
import RestoreIcon from '@mui/icons-material/Restore';
import { Alert, Box, Button, IconButton, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Tooltip, Typography } from '@mui/material';
import { useEffect, useState } from 'react';
import type { BackupEntry, FileEntry } from '../../shared/types';
import { formatBytes, nsm } from '../api/client';
import { useI18n } from '../i18n';
import { useAppStore } from '../store/useAppStore';

export function BackupsPage() {
  const { activeServerId, connection, setError } = useAppStore();
  const { language, t } = useI18n();
  const [worlds, setWorlds] = useState<FileEntry[]>([]);
  const [backups, setBackups] = useState<BackupEntry[]>([]);
  const [exporting, setExporting] = useState(false);
  const [exportPath, setExportPath] = useState('');
  const connected = connection?.status === 'connected' && activeServerId;
  const labels =
    language === 'ja'
      ? {
          exportTitle: 'サーバー全データをエクスポート',
          exportHelp: 'Minecraft root全体を .tar.gz にまとめてDownloadsへ保存します。別サービスへ移行するときの丸ごとバックアップとして使えます。',
          exportButton: 'サーバー全データをエクスポート',
          exporting: 'エクスポート中...',
          exportDone: 'エクスポート完了',
          confirmExport: 'サーバー全データを .tar.gz でエクスポートします。データ量が多い場合は時間がかかります。開始しますか？'
        }
      : {
          exportTitle: 'Export all server data',
          exportHelp: 'Archives the entire Minecraft root as a .tar.gz file and saves it to Downloads. Use this for migration to another host or service.',
          exportButton: 'Export all server data',
          exporting: 'Exporting...',
          exportDone: 'Export complete',
          confirmExport: 'Export all server data as a .tar.gz file. Large servers may take a while. Start now?'
        };

  const refresh = async () => {
    if (!activeServerId) return;
    try {
      const [worldList, backupList] = await Promise.all([nsm.minecraft.worlds(activeServerId), nsm.minecraft.backups(activeServerId)]);
      setWorlds(worldList);
      setBackups(backupList);
    } catch (error) {
      setError((error as Error).message);
    }
  };

  useEffect(() => {
    if (connected) void refresh();
  }, [connected, activeServerId]);

  const backup = async (sourcePath: string) => {
    if (!activeServerId) return;
    await nsm.minecraft.createBackup(activeServerId, sourcePath);
    await refresh();
  };

  const exportServerData = async () => {
    if (!activeServerId || !window.confirm(labels.confirmExport)) return;
    setExporting(true);
    setExportPath('');
    try {
      const result = await nsm.minecraft.exportServerData(activeServerId);
      setExportPath(result.localPath);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <Box sx={{ height: '100%', overflow: 'auto', p: 2 }}>
      <Typography variant="h5" sx={{ fontWeight: 900, mb: 2 }}>
        {t('backups')}
      </Typography>
      <Paper sx={{ p: 2, mb: 2, border: '1px solid #26313a' }}>
        <Stack spacing={1.5}>
          <Stack direction="row" alignItems="center" spacing={1}>
            <BackupIcon color="primary" />
            <Typography variant="h6" sx={{ fontWeight: 900 }}>
              {labels.exportTitle}
            </Typography>
            <Button sx={{ ml: 'auto' }} startIcon={<DownloadIcon />} onClick={() => void exportServerData()} disabled={!connected || exporting}>
              {exporting ? labels.exporting : labels.exportButton}
            </Button>
          </Stack>
          <Typography variant="body2" color="text.secondary">
            {labels.exportHelp}
          </Typography>
          {exportPath && <Alert severity="success">{labels.exportDone}: {exportPath}</Alert>}
        </Stack>
      </Paper>
      <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
        <Paper sx={{ border: '1px solid #26313a', overflow: 'hidden' }}>
          <Stack direction="row" alignItems="center" sx={{ p: 1.5 }}>
            <Typography variant="h6" sx={{ fontWeight: 900 }}>{t('worlds')}</Typography>
            <Button sx={{ ml: 'auto' }} onClick={refresh} disabled={!connected}>{t('refresh')}</Button>
          </Stack>
          <Table size="small">
            <TableHead>
              <TableRow><TableCell>{t('name')}</TableCell><TableCell>{t('modified')}</TableCell><TableCell align="right">{t('actions')}</TableCell></TableRow>
            </TableHead>
            <TableBody>
              {worlds.map((world) => (
                <TableRow key={world.path}>
                  <TableCell>{world.name}</TableCell>
                  <TableCell>{new Date(world.modifiedAt).toLocaleString()}</TableCell>
                  <TableCell align="right">
                    <Tooltip title={t('createBackup')}><IconButton onClick={() => void backup(world.path)}><BackupIcon /></IconButton></Tooltip>
                    <Tooltip title={t('downloadAsTar')}><IconButton onClick={() => activeServerId && void nsm.sftp.download(activeServerId, world.path)}><DownloadIcon /></IconButton></Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Paper>
        <Paper sx={{ border: '1px solid #26313a', overflow: 'hidden' }}>
          <Stack direction="row" alignItems="center" sx={{ p: 1.5 }}>
            <Typography variant="h6" sx={{ fontWeight: 900 }}>{t('backupGenerations')}</Typography>
          </Stack>
          <Table size="small">
            <TableHead>
              <TableRow><TableCell>{t('name')}</TableCell><TableCell>{t('size')}</TableCell><TableCell>{t('modified')}</TableCell><TableCell align="right">{t('actions')}</TableCell></TableRow>
            </TableHead>
            <TableBody>
              {backups.map((backupEntry) => (
                <TableRow key={backupEntry.path}>
                  <TableCell>{backupEntry.name}</TableCell>
                  <TableCell>{formatBytes(backupEntry.size)}</TableCell>
                  <TableCell>{new Date(backupEntry.modifiedAt).toLocaleString()}</TableCell>
                  <TableCell align="right">
                    <Tooltip title={t('restore')}>
                      <IconButton onClick={() => {
                        const target = window.prompt(t('targetWorldPath'));
                        if (target && activeServerId) void nsm.minecraft.restoreBackup(activeServerId, backupEntry.path, target);
                      }}>
                        <RestoreIcon />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title={t('download')}><IconButton onClick={() => activeServerId && void nsm.sftp.download(activeServerId, backupEntry.path)}><DownloadIcon /></IconButton></Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Paper>
      </Box>
    </Box>
  );
}
