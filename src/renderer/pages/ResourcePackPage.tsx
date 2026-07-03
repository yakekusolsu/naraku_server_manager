import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';
import LinkIcon from '@mui/icons-material/Link';
import PowerSettingsNewIcon from '@mui/icons-material/PowerSettingsNew';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { Alert, Box, Button, FormControlLabel, MenuItem, Paper, Stack, Switch, TextField, Typography } from '@mui/material';
import { useEffect, useMemo, useState } from 'react';
import type { ResourcePackApplyResult } from '../../shared/types';
import { nsm } from '../api/client';
import { useI18n } from '../i18n';
import { useAppStore } from '../store/useAppStore';

export function ResourcePackPage() {
  const { activeServerId, profiles, connection, setError } = useAppStore();
  const { language, t } = useI18n();
  const active = useMemo(() => profiles.find((profile) => profile.id === activeServerId), [profiles, activeServerId]);
  const [localPath, setLocalPath] = useState('');
  const [publicUrl, setPublicUrl] = useState('');
  const [scheme, setScheme] = useState<'http' | 'https'>('http');
  const [publicHost, setPublicHost] = useState('');
  const [prompt, setPrompt] = useState('');
  const [required, setRequired] = useState(false);
  const [result, setResult] = useState<ResourcePackApplyResult | null>(null);
  const [message, setMessage] = useState('');
  const [hasItemsAdder, setHasItemsAdder] = useState(false);
  const [checkingItemsAdder, setCheckingItemsAdder] = useState(false);
  const connected = connection?.status === 'connected' && activeServerId;

  useEffect(() => {
    if (!activeServerId || connection?.status !== 'connected') {
      setHasItemsAdder(false);
      return;
    }
    setCheckingItemsAdder(true);
    nsm.minecraft
      .plugins(activeServerId)
      .then((plugins) => {
        setHasItemsAdder(plugins.some((plugin) => plugin.name.toLowerCase() === 'itemsadder' || plugin.fileName.toLowerCase().includes('itemsadder')));
      })
      .catch((error) => setError((error as Error).message))
      .finally(() => setCheckingItemsAdder(false));
  }, [activeServerId, connection?.status, setError]);

  const pickFile = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setLocalPath(nsm.sftp.getPathForFile(file));
  };

  const selectedFileName = localPath.split(/[\\/]/).pop() || '';

  const generatePublicUrl = () => {
    const host = (publicHost || active?.host || '').trim();
    if (!host || !selectedFileName) return;
    setPublicUrl(`${scheme}://${host}/resourcepacks/${encodeURIComponent(selectedFileName)}`);
    if (!publicHost) {
      setPublicHost(host);
    }
  };

  const apply = async () => {
    if (!activeServerId) return;
    try {
      const applied = await nsm.minecraft.applyResourcePack(activeServerId, localPath, publicUrl, prompt, required);
      setResult(applied);
      setMessage(t('resourcePackApplied'));
    } catch (error) {
      setError((error as Error).message);
    }
  };

  const setEnabled = async (enabled: boolean) => {
    if (!activeServerId) return;
    try {
      await nsm.minecraft.setResourcePackEnabled(activeServerId, enabled, publicUrl, prompt, required);
      setMessage(enabled ? t('resourcePackEnabled') : t('resourcePackDisabled'));
    } catch (error) {
      setError((error as Error).message);
    }
  };

  const itemsAdderRealtimeApply = async () => {
    if (!activeServerId) return;
    try {
      const response = await nsm.minecraft.itemsAdderRealtimeApply(activeServerId);
      const label = language === 'ja' ? 'ItemsAdder にリアルタイム反映コマンドを送信しました' : 'Sent realtime apply command to ItemsAdder';
      setMessage(`${label}${response.stdout ? `: ${response.stdout}` : ''}`);
    } catch (error) {
      setError((error as Error).message);
    }
  };

  return (
    <Box sx={{ height: '100%', overflow: 'auto', p: 3 }}>
      <Typography variant="h5" sx={{ fontWeight: 900, mb: 2 }}>
        {t('resourcePacks')}
      </Typography>
      <Paper sx={{ p: 2, border: '1px solid #26313a', maxWidth: 820 }}>
        <Stack spacing={2}>
          <Alert severity="info">{t('resourcePackHelp')}</Alert>
          <Stack direction="row" spacing={1} alignItems="center">
            <Button component="label" startIcon={<UploadFileIcon />} disabled={!connected}>
              {t('selectZip')}
              <input hidden type="file" accept=".zip" onChange={(event) => pickFile(event.target.files)} />
            </Button>
            <Typography variant="body2" color="text.secondary">
              {localPath ? `${t('selectedFile')}: ${localPath}` : t('resourcePackZip')}
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1}>
            <TextField select label={t('publicUrlScheme')} value={scheme} onChange={(event) => setScheme(event.target.value as 'http' | 'https')} sx={{ width: 140 }}>
              <MenuItem value="http">http</MenuItem>
              <MenuItem value="https">https</MenuItem>
            </TextField>
            <TextField label={t('publicUrlHost')} placeholder={active?.host || ''} value={publicHost} onChange={(event) => setPublicHost(event.target.value)} sx={{ flex: 1 }} />
            <Button startIcon={<LinkIcon />} onClick={generatePublicUrl} disabled={!selectedFileName || !(publicHost || active?.host)}>
              {t('generatePublicUrl')}
            </Button>
          </Stack>
          <TextField label={t('publicResourcePackUrl')} value={publicUrl} onChange={(event) => setPublicUrl(event.target.value)} fullWidth />
          <TextField label={t('resourcePackPrompt')} value={prompt} onChange={(event) => setPrompt(event.target.value)} fullWidth />
          <FormControlLabel control={<Switch checked={required} onChange={(event) => setRequired(event.target.checked)} />} label={t('requireResourcePack')} />
          <Stack direction="row" spacing={1}>
            <Button startIcon={<CheckCircleIcon />} onClick={apply} disabled={!connected || !localPath || !publicUrl}>
              {t('applyResourcePack')}
            </Button>
            <Button startIcon={<PowerSettingsNewIcon />} onClick={() => void setEnabled(true)} disabled={!connected || !publicUrl} color="secondary">
              {t('enableResourcePack')}
            </Button>
            <Button startIcon={<PowerSettingsNewIcon />} onClick={() => void setEnabled(false)} disabled={!connected} color="warning">
              {t('disableResourcePack')}
            </Button>
            <Button
              startIcon={<AutoFixHighIcon />}
              onClick={() => void itemsAdderRealtimeApply()}
              disabled={!connected || checkingItemsAdder || !hasItemsAdder}
              color="success"
              title={hasItemsAdder ? undefined : language === 'ja' ? 'ItemsAdder が見つかると押せます' : 'Enabled when ItemsAdder is detected'}
            >
              {language === 'ja' ? 'ItemsAdder リアルタイム反映' : 'ItemsAdder realtime apply'}
            </Button>
          </Stack>
          {message && <Alert severity="success">{message}</Alert>}
          {result && (
            <Alert severity="success">
              {t('resourcePackApplied')}: {result.fileName} / SHA1 {result.sha1}
            </Alert>
          )}
        </Stack>
      </Paper>
    </Box>
  );
}
