import SaveIcon from '@mui/icons-material/Save';
import { Box, Button, Paper, Stack, TextField, Typography } from '@mui/material';
import { yaml } from '@codemirror/lang-yaml';
import CodeMirror from '@uiw/react-codemirror';
import { useEffect, useMemo, useState } from 'react';
import { nsm, remoteJoin } from '../api/client';
import { useI18n } from '../i18n';
import { useAppStore } from '../store/useAppStore';

export function PluginConfigPage() {
  const { activeServerId, profiles, connection, setError } = useAppStore();
  const { t } = useI18n();
  const active = useMemo(() => profiles.find((profile) => profile.id === activeServerId), [profiles, activeServerId]);
  const [remotePath, setRemotePath] = useState('');
  const [content, setContent] = useState('');
  const [originalContent, setOriginalContent] = useState('');
  const connected = connection?.status === 'connected' && activeServerId;

  useEffect(() => {
    if (active?.rootPath && !remotePath) {
      setRemotePath(remoteJoin(active.rootPath, 'plugins'));
    }
  }, [active?.rootPath, remotePath]);

  const load = async () => {
    if (!activeServerId || !remotePath) return;
    try {
      const result = await nsm.sftp.read(activeServerId, remotePath);
      setContent(result.content);
      setOriginalContent(result.content);
    } catch (error) {
      setError((error as Error).message);
    }
  };

  const save = async () => {
    if (!activeServerId || !remotePath) return;
    const backupPath = `${remotePath}.bak-${new Date().toISOString().replace(/[:.]/g, '-')}`;
    try {
      await nsm.sftp.write(activeServerId, backupPath, originalContent);
      await nsm.sftp.write(activeServerId, remotePath, content);
      setOriginalContent(content);
    } catch (error) {
      setError((error as Error).message);
    }
  };

  return (
    <Box sx={{ height: '100%', p: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Stack direction="row" spacing={1} alignItems="center">
        <Typography variant="h5" sx={{ fontWeight: 900 }}>
          {t('pluginConfigEditor')}
        </Typography>
        <TextField size="small" label={t('remoteConfigPath')} value={remotePath} onChange={(event) => setRemotePath(event.target.value)} sx={{ flex: 1 }} />
        <Button onClick={load} disabled={!connected}>
          {t('load')}
        </Button>
        <Button startIcon={<SaveIcon />} onClick={save} disabled={!connected || !remotePath}>
          {t('save')}
        </Button>
      </Stack>
      <Paper sx={{ flex: 1, overflow: 'hidden', border: '1px solid #26313a' }}>
        <CodeMirror value={content} height="100%" theme="dark" extensions={[yaml()]} onChange={setContent} basicSetup={{ lineNumbers: true, foldGutter: true }} />
      </Paper>
    </Box>
  );
}
