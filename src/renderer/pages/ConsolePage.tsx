import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DownloadIcon from '@mui/icons-material/Download';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import SearchIcon from '@mui/icons-material/Search';
import { Box, Button, IconButton, InputAdornment, Paper, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { useEffect, useMemo, useRef, useState } from 'react';
import { nsm } from '../api/client';
import { useI18n } from '../i18n';
import { useAppStore } from '../store/useAppStore';

export function ConsolePage() {
  const { activeServerId, connection, setError } = useAppStore();
  const { t } = useI18n();
  const [lines, setLines] = useState<string[]>([]);
  const [command, setCommand] = useState('');
  const [query, setQuery] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const connected = connection?.status === 'connected' && activeServerId;

  useEffect(() => {
    if (!activeServerId || connection?.status !== 'connected') return;
    const dispose = nsm.ssh.onLog((payload) => {
      if (payload.serverId === activeServerId) {
        setLines((current) => [...current.slice(-1999), payload.line]);
      }
    });
    void nsm.ssh.startLog(activeServerId).catch((error) => setError(error.message));
    return () => {
      dispose();
      void nsm.ssh.stopLog(activeServerId);
    };
  }, [activeServerId, connection?.status, setError]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [lines.length]);

  const filtered = useMemo(() => {
    if (!query) return lines;
    return lines.filter((line) => line.toLowerCase().includes(query.toLowerCase()));
  }, [lines, query]);

  const send = async () => {
    if (!activeServerId || !command.trim()) return;
    try {
      const result = await nsm.ssh.exec(activeServerId, command);
      setLines((current) => [...current, `> ${command}`, ...result.stdout.split(/\r?\n/).filter(Boolean), ...result.stderr.split(/\r?\n/).filter(Boolean)]);
      setCommand('');
    } catch (error) {
      setError((error as Error).message);
    }
  };

  const copy = async () => navigator.clipboard.writeText(lines.join('\n'));
  const save = () => {
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nsm-log-${new Date().toISOString().replace(/[:.]/g, '-')}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', p: 2, gap: 1.5 }}>
      <Stack direction="row" spacing={1} alignItems="center">
        <Typography variant="h5" sx={{ fontWeight: 900 }}>
          {t('console')}
        </Typography>
        <TextField
          size="small"
          placeholder={t('searchLogs')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          sx={{ ml: 'auto', width: 280 }}
          InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> }}
        />
        <Tooltip title={t('copyLogs')}>
          <IconButton onClick={copy}>
            <ContentCopyIcon />
          </IconButton>
        </Tooltip>
        <Tooltip title={t('saveLogs')}>
          <IconButton onClick={save}>
            <DownloadIcon />
          </IconButton>
        </Tooltip>
      </Stack>
      <Paper sx={{ flex: 1, minHeight: 0, bgcolor: '#05080b', border: '1px solid #26313a', p: 1.5, overflow: 'auto', fontFamily: 'Consolas, monospace', fontSize: 13 }}>
        {filtered.map((line, index) => {
          const color = /ERROR|Exception|SEVERE/i.test(line) ? '#ff6b6b' : /WARN|WARNING/i.test(line) ? '#f0b429' : '#c9d1d9';
          return (
            <Box key={`${index}-${line}`} component="pre" sx={{ m: 0, whiteSpace: 'pre-wrap', color }}>
              {line}
            </Box>
          );
        })}
        <div ref={bottomRef} />
      </Paper>
      <Stack direction="row" spacing={1}>
        <TextField
          fullWidth
          size="small"
          placeholder={t('enterSshCommand')}
          value={command}
          onChange={(event) => setCommand(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void send();
          }}
          disabled={!connected}
        />
        <Button startIcon={<PlayArrowIcon />} onClick={send} disabled={!connected}>
          {t('send')}
        </Button>
      </Stack>
    </Box>
  );
}
