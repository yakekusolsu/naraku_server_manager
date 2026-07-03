import DeleteIcon from '@mui/icons-material/Delete';
import DownloadIcon from '@mui/icons-material/Download';
import KeyIcon from '@mui/icons-material/Key';
import SaveIcon from '@mui/icons-material/Save';
import ScienceIcon from '@mui/icons-material/Science';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { Box, Button, Divider, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { useEffect, useMemo, useState } from 'react';
import type { AuthType, ServerProfile } from '../../shared/types';
import { nsm } from '../api/client';
import { useI18n } from '../i18n';
import { useAppStore } from '../store/useAppStore';

const emptyProfile: ServerProfile = {
  id: '',
  name: '',
  host: '',
  port: 22,
  username: '',
  authType: 'password',
  password: '',
  privateKeyPath: '',
  passphrase: '',
  sudoPassword: '',
  rootPath: '/opt/minecraft',
  serviceName: 'minecraft',
  startCommand: 'sudo systemctl start minecraft',
  stopCommand: 'sudo systemctl stop minecraft',
  restartCommand: 'sudo systemctl restart minecraft',
  killCommand: 'sudo systemctl kill minecraft',
  logPath: '/opt/minecraft/logs/latest.log',
  tpsCommand: ''
};

export function ServersPage() {
  const { profiles, activeServerId, setActiveServer, loadProfiles, setError } = useAppStore();
  const { language, t } = useI18n();
  const activeSafe = useMemo(() => profiles.find((item) => item.id === activeServerId), [profiles, activeServerId]);
  const [profile, setProfile] = useState<ServerProfile>(emptyProfile);
  const [testResult, setTestResult] = useState('');
  const [exportPath, setExportPath] = useState('');
  const [importStatus, setImportStatus] = useState('');
  const labels =
    language === 'ja'
      ? {
          exportSettings: '\u8a2d\u5b9a\u3092\u30a8\u30af\u30b9\u30dd\u30fc\u30c8',
          importSettings: '\u8a2d\u5b9a\u3092\u30a4\u30f3\u30dd\u30fc\u30c8',
          exportDone: 'SSH\u8a2d\u5b9a\u3092\u66f8\u304d\u51fa\u3057\u307e\u3057\u305f',
          importDone: 'SSH\u8a2d\u5b9a\u3092\u8aad\u307f\u8fbc\u307f\u307e\u3057\u305f',
          exportHelp:
            '\u30d1\u30b9\u30ef\u30fc\u30c9\u3001sudo\u30d1\u30b9\u30ef\u30fc\u30c9\u3001\u79d8\u5bc6\u9375\u30d1\u30b9\u30d5\u30ec\u30fc\u30ba\u306f\u5b89\u5168\u306e\u305f\u3081\u542b\u3081\u307e\u305b\u3093\u3002\u79fb\u884c\u5148PC\u3067\u518d\u5165\u529b\u3057\u3066\u304f\u3060\u3055\u3044\u3002'
        }
      : {
          exportSettings: 'Export settings',
          importSettings: 'Import settings',
          exportDone: 'SSH settings exported',
          importDone: 'SSH settings imported',
          exportHelp: 'Passwords, sudo passwords and private key passphrases are not included. Re-enter them on the destination PC.'
        };

  useEffect(() => {
    if (!activeSafe) {
      setProfile(emptyProfile);
      return;
    }
    setProfile({
      ...emptyProfile,
      ...activeSafe,
      password: '',
      passphrase: '',
      sudoPassword: ''
    });
  }, [activeSafe]);

  const update = <K extends keyof ServerProfile>(key: K, value: ServerProfile[K]) => setProfile((current) => ({ ...current, [key]: value }));

  const updateAuthType = (authType: AuthType) => {
    setProfile((current) => ({
      ...current,
      authType,
      password: authType === 'password' ? current.password : '',
      privateKeyPath: authType === 'privateKey' ? current.privateKeyPath : '',
      passphrase: authType === 'privateKey' ? current.passphrase : ''
    }));
  };

  const save = async () => {
    try {
      if (profile.authType === 'password' && !profile.password && !activeSafe?.hasPassword) {
        setError(t('passwordRequired'));
        return;
      }
      if (profile.authType === 'privateKey' && !profile.privateKeyPath) {
        setError(t('privateKeyPathRequired'));
        return;
      }
      const next = await nsm.profiles.save(profile);
      await loadProfiles();
      setActiveServer(profile.id || next[next.length - 1]?.id || null);
    } catch (error) {
      setError((error as Error).message);
    }
  };

  const remove = async () => {
    if (!profile.id || !window.confirm(t('deleteSshProfileConfirm'))) return;
    await nsm.profiles.remove(profile.id);
    await loadProfiles();
  };

  const test = async () => {
    try {
      const result = await nsm.ssh.test(profile);
      setTestResult(`${result.stdout}\n${result.stderr}`.trim());
    } catch (error) {
      setTestResult((error as Error).message);
    }
  };

  const exportSettings = async () => {
    try {
      const result = await nsm.profiles.exportSettings();
      setExportPath(result.localPath);
      setImportStatus('');
    } catch (error) {
      setError((error as Error).message);
    }
  };

  const importSettings = async () => {
    try {
      const imported = await nsm.profiles.importSettings();
      if (!imported) return;
      await loadProfiles();
      setActiveServer(imported[0]?.id || null);
      setExportPath('');
      setImportStatus(`${labels.importDone}: ${imported.length}`);
    } catch (error) {
      setError((error as Error).message);
    }
  };

  return (
    <Box sx={{ height: '100%', overflow: 'auto', p: 3 }}>
      <Stack direction="row" alignItems="center" sx={{ mb: 2 }}>
        <Typography variant="h5" sx={{ fontWeight: 900 }}>
          {t('sshProfiles')}
        </Typography>
        <Button sx={{ ml: 'auto' }} startIcon={<DownloadIcon />} onClick={() => void exportSettings()}>
          {labels.exportSettings}
        </Button>
        <Button sx={{ ml: 1 }} startIcon={<UploadFileIcon />} onClick={() => void importSettings()}>
          {labels.importSettings}
        </Button>
        <Button sx={{ ml: 1 }} onClick={() => setProfile(emptyProfile)}>
          {t('new')}
        </Button>
        <Button sx={{ ml: 1 }} color="error" startIcon={<DeleteIcon />} onClick={remove} disabled={!profile.id}>
          {t('delete')}
        </Button>
      </Stack>
      {(exportPath || importStatus) && (
        <Paper sx={{ p: 1.5, mb: 2, border: '1px solid #26313a' }}>
          <Typography variant="body2" sx={{ fontWeight: 800 }}>
            {exportPath ? `${labels.exportDone}: ${exportPath}` : importStatus}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {labels.exportHelp}
          </Typography>
        </Paper>
      )}
      <Paper sx={{ p: 2, border: '1px solid #26313a', maxWidth: 1040 }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(220px, 1fr))', gap: 2 }}>
          <TextField label={t('name')} value={profile.name} onChange={(event) => update('name', event.target.value)} />
          <TextField label={t('ipHost')} value={profile.host} onChange={(event) => update('host', event.target.value)} />
          <TextField label={t('port')} type="number" value={profile.port} onChange={(event) => update('port', Number(event.target.value))} />
          <TextField label={t('username')} value={profile.username} onChange={(event) => update('username', event.target.value)} />
          <TextField select label={t('authType')} value={profile.authType} onChange={(event) => updateAuthType(event.target.value as AuthType)}>
            <MenuItem value="password">{t('password')}</MenuItem>
            <MenuItem value="privateKey">{t('privateKey')}</MenuItem>
          </TextField>
          {profile.authType === 'password' ? (
            <TextField label={activeSafe?.hasPassword ? t('passwordOnlyToChange') : t('password')} type="password" value={profile.password || ''} onChange={(event) => update('password', event.target.value)} />
          ) : (
            <TextField label={t('privateKeyPath')} value={profile.privateKeyPath || ''} onChange={(event) => update('privateKeyPath', event.target.value)} />
          )}
          {profile.authType === 'privateKey' && (
            <TextField label={activeSafe?.hasPassphrase ? t('passphraseOnlyToChange') : t('passphrase')} type="password" value={profile.passphrase || ''} onChange={(event) => update('passphrase', event.target.value)} />
          )}
          <TextField label={activeSafe?.hasSudoPassword ? t('sudoPasswordOnlyToChange') : t('sudoPassword')} type="password" value={profile.sudoPassword || ''} onChange={(event) => update('sudoPassword', event.target.value)} />
          <TextField label={t('minecraftRoot')} value={profile.rootPath} onChange={(event) => update('rootPath', event.target.value)} />
          <TextField label={t('systemdService')} value={profile.serviceName} onChange={(event) => update('serviceName', event.target.value)} />
          <TextField label={t('latestLogPath')} value={profile.logPath} onChange={(event) => update('logPath', event.target.value)} />
        </Box>
        <Divider sx={{ my: 2 }} />
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(260px, 1fr))', gap: 2 }}>
          <TextField label={t('startCommand')} value={profile.startCommand} onChange={(event) => update('startCommand', event.target.value)} />
          <TextField label={t('stopCommand')} value={profile.stopCommand} onChange={(event) => update('stopCommand', event.target.value)} />
          <TextField label={t('restartCommand')} value={profile.restartCommand} onChange={(event) => update('restartCommand', event.target.value)} />
          <TextField label={t('killCommand')} value={profile.killCommand} onChange={(event) => update('killCommand', event.target.value)} />
          <TextField label={t('tpsCommand')} value={profile.tpsCommand || ''} onChange={(event) => update('tpsCommand', event.target.value)} />
        </Box>
        <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
          <Button startIcon={<ScienceIcon />} onClick={test}>{t('testConnection')}</Button>
          <Button startIcon={<SaveIcon />} onClick={save}>{t('save')}</Button>
          <Button startIcon={<KeyIcon />} variant="outlined">{t('credentialsEncrypted')}</Button>
        </Stack>
        {testResult && (
          <Paper sx={{ mt: 2, p: 1.5, bgcolor: '#05080b', fontFamily: 'Consolas, monospace', whiteSpace: 'pre-wrap' }}>
            {testResult}
          </Paper>
        )}
      </Paper>
    </Box>
  );
}
