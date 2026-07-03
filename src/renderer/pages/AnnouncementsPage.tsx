import CampaignIcon from '@mui/icons-material/Campaign';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import SettingsInputComponentIcon from '@mui/icons-material/SettingsInputComponent';
import ScheduleIcon from '@mui/icons-material/Schedule';
import { Alert, Box, Button, Paper, Stack, TextField, Typography } from '@mui/material';
import { useEffect, useMemo, useRef, useState } from 'react';
import { nsm } from '../api/client';
import { useI18n } from '../i18n';
import { useAppStore } from '../store/useAppStore';

interface ScheduledRestart {
  targetAt: number;
  warnings: number[];
}

export function AnnouncementsPage() {
  const { activeServerId, connection, setError } = useAppStore();
  const { language } = useI18n();
  const [message, setMessage] = useState('&a\u304a\u77e5\u3089\u305b: &f');
  const [restartAt, setRestartAt] = useState('');
  const [restartAfterMinutes, setRestartAfterMinutes] = useState('10');
  const [warningMinutes, setWarningMinutes] = useState('10,5,1');
  const [restartMessage, setRestartMessage] = useState('&c\u30b5\u30fc\u30d0\u30fc\u3092\u518d\u8d77\u52d5\u3057\u307e\u3059\u3002');
  const [status, setStatus] = useState('');
  const [scheduled, setScheduled] = useState<ScheduledRestart | null>(null);
  const timersRef = useRef<number[]>([]);
  const connected = connection?.status === 'connected' && activeServerId;

  const labels = useMemo(
    () =>
      language === 'ja'
        ? {
            title: '\u304a\u77e5\u3089\u305b / \u6642\u9593\u6307\u5b9a\u518d\u8d77\u52d5',
            message: '\u304a\u77e5\u3089\u305b\u6587\u7ae0',
            send: '\u5168\u54e1\u306b\u9001\u4fe1',
            hint: '\u30b2\u30fc\u30e0\u5185\u30c1\u30e3\u30c3\u30c8\u3078\u5168\u54e1\u9001\u4fe1\u3057\u307e\u3059\u3002&a\u3001&c\u3001&l\u3001&r \u306a\u3069\u306eMinecraft\u30ab\u30e9\u30fc\u30b3\u30fc\u30c9\u3001\u592a\u6587\u5b57\u3001\u7d75\u6587\u5b57\u304c\u4f7f\u3048\u307e\u3059\u3002',
            rconTitle: 'RCON\u8a2d\u5b9a',
            rconHelp: '\u304a\u77e5\u3089\u305b\u9001\u4fe1\u306b\u306fRCON\u304c\u5fc5\u8981\u3067\u3059\u3002\u672a\u8a2d\u5b9a\u306e\u5834\u5408\u306f\u4e0b\u306e\u30dc\u30bf\u30f3\u3067 server.properties \u306b enable-rcon=true \u3068 rcon.password \u3092\u8ffd\u52a0\u3057\u3001Minecraft\u30b5\u30fc\u30d0\u30fc\u3092\u518d\u8d77\u52d5\u3057\u3066\u304f\u3060\u3055\u3044\u3002',
            enableRcon: 'RCON\u8a2d\u5b9a\u3092\u6709\u52b9\u5316',
            rconSaved: 'RCON\u8a2d\u5b9a\u3092\u4fdd\u5b58\u3057\u307e\u3057\u305f\u3002\u53cd\u6620\u3059\u308b\u306b\u306fMinecraft\u30b5\u30fc\u30d0\u30fc\u3092\u518d\u8d77\u52d5\u3057\u3066\u304f\u3060\u3055\u3044\u3002',
            restartAt: '\u518d\u8d77\u52d5\u65e5\u6642',
            restartAfterMinutes: '\u4f55\u5206\u5f8c\u306b\u518d\u8d77\u52d5',
            warningMinutes: '\u4e8b\u524d\u304a\u77e5\u3089\u305b\uff08\u5206\u3001\u30ab\u30f3\u30de\u533a\u5207\u308a\uff09',
            restartMessage: '\u518d\u8d77\u52d5\u30e1\u30c3\u30bb\u30fc\u30b8',
            schedule: '\u518d\u8d77\u52d5\u3092\u4e88\u7d04',
            scheduleAfter: '\u5206\u5f8c\u306b\u518d\u8d77\u52d5',
            cancel: '\u4e88\u7d04\u3092\u30ad\u30e3\u30f3\u30bb\u30eb',
            sent: '\u304a\u77e5\u3089\u305b\u3092\u9001\u4fe1\u3057\u307e\u3057\u305f',
            scheduled: '\u518d\u8d77\u52d5\u3092\u4e88\u7d04\u3057\u307e\u3057\u305f',
            canceled: '\u4e88\u7d04\u3092\u30ad\u30e3\u30f3\u30bb\u30eb\u3057\u307e\u3057\u305f',
            noFuture: '\u73fe\u5728\u3088\u308a\u5f8c\u306e\u65e5\u6642\u3092\u6307\u5b9a\u3057\u3066\u304f\u3060\u3055\u3044',
            invalidMinutes: '1\u4ee5\u4e0a\u306e\u5206\u6570\u3092\u6307\u5b9a\u3057\u3066\u304f\u3060\u3055\u3044',
            restartNow: '\u518d\u8d77\u52d5\u3092\u5b9f\u884c\u3057\u307e\u3059',
            minutesLater: '\u5206\u5f8c',
            restartTitleSuffix: '\u306b\u518d\u8d77\u52d5\u3057\u307e\u3059'
          }
        : {
            title: 'Announcements / Scheduled Restart',
            message: 'Announcement message',
            send: 'Send to all players',
            hint: 'Sends to all players in chat. Minecraft color codes such as &a, &c, &l and &r are supported. Emoji can be typed directly.',
            rconTitle: 'RCON Settings',
            rconHelp: 'Announcements require RCON. If it is not configured, use the button below to set enable-rcon=true and rcon.password in server.properties, then restart the Minecraft server.',
            enableRcon: 'Enable RCON settings',
            rconSaved: 'RCON settings saved. Restart the Minecraft server to apply them.',
            restartAt: 'Restart date/time',
            restartAfterMinutes: 'Restart after minutes',
            warningMinutes: 'Warnings before restart (minutes, comma separated)',
            restartMessage: 'Restart message',
            schedule: 'Schedule restart',
            scheduleAfter: 'Restart after minutes',
            cancel: 'Cancel schedule',
            sent: 'Announcement sent',
            scheduled: 'Restart scheduled',
            canceled: 'Schedule canceled',
            noFuture: 'Choose a future date/time',
            invalidMinutes: 'Enter a number of minutes greater than 0',
            restartNow: 'Restarting now',
            minutesLater: ' min',
            restartTitleSuffix: ' until restart'
          },
    [language]
  );

  useEffect(() => {
    return () => {
      timersRef.current.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  const clearTimers = () => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    timersRef.current = [];
  };

  const enableRcon = async () => {
    if (!activeServerId) return;
    try {
      await nsm.minecraft.enableRcon(activeServerId);
      setStatus(labels.rconSaved);
    } catch (error) {
      setError((error as Error).message);
    }
  };

  const sendAnnouncement = async (text = message) => {
    if (!activeServerId) return;
    try {
      await nsm.minecraft.broadcast(activeServerId, text);
      setStatus(labels.sent);
    } catch (error) {
      setError((error as Error).message);
    }
  };

  const sendRestartTitle = async (minute: number | null) => {
    if (!activeServerId) return;
    const middle = minute === null ? `&c&l${labels.restartNow}` : `&c&l${minute}${labels.minutesLater}${labels.restartTitleSuffix}`;
    await nsm.minecraft.title(activeServerId, `&6---------------------------\n${middle}\n&6---------------------------`);
  };

  const scheduleRestartAt = (targetAt: number, firstTitleMinute?: number) => {
    if (!activeServerId) return;
    const now = Date.now();
    if (!Number.isFinite(targetAt) || targetAt <= now) {
      setError(labels.noFuture);
      return;
    }

    clearTimers();
    if (firstTitleMinute) {
      void sendRestartTitle(firstTitleMinute).catch((error) => setError((error as Error).message));
    }
    const warnings = warningMinutes
      .split(',')
      .map((value) => Number(value.trim()))
      .filter((value) => Number.isFinite(value) && value > 0)
      .sort((a, b) => b - a);

    for (const minute of warnings) {
      const delay = targetAt - now - minute * 60_000;
      if (delay > 0) {
        timersRef.current.push(
          window.setTimeout(() => {
            void sendRestartTitle(minute).catch((error) => setError((error as Error).message));
          }, delay)
        );
      }
    }

    timersRef.current.push(
      window.setTimeout(async () => {
        if (!activeServerId) return;
        try {
          await nsm.minecraft.title(activeServerId, `&6---------------------------\n&c&l${labels.restartNow}\n&6---------------------------`);
          await nsm.ssh.control(activeServerId, 'restart');
          setScheduled(null);
          setStatus(labels.restartNow);
        } catch (error) {
          setError((error as Error).message);
        }
      }, targetAt - now)
    );

    setScheduled({ targetAt, warnings });
    setStatus(labels.scheduled);
  };

  const scheduleRestart = () => {
    scheduleRestartAt(new Date(restartAt).getTime());
  };

  const scheduleRestartAfter = () => {
    const minutes = Number(restartAfterMinutes);
    if (!Number.isFinite(minutes) || minutes <= 0) {
      setError(labels.invalidMinutes);
      return;
    }
    scheduleRestartAt(Date.now() + minutes * 60_000, minutes);
  };

  const cancelSchedule = () => {
    clearTimers();
    setScheduled(null);
    setStatus(labels.canceled);
  };

  return (
    <Box sx={{ height: '100%', overflow: 'auto', p: 3 }}>
      <Typography variant="h5" sx={{ fontWeight: 900, mb: 2 }}>
        {labels.title}
      </Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(360px, 1fr) minmax(360px, 1fr)', gap: 2 }}>
        <Paper sx={{ p: 2, border: '1px solid #26313a' }}>
          <Stack spacing={2}>
            <Stack direction="row" spacing={1} alignItems="center">
              <CampaignIcon color="primary" />
              <Typography variant="h6" sx={{ fontWeight: 900 }}>
                {labels.message}
              </Typography>
            </Stack>
            <Alert severity="info">{labels.hint}</Alert>
            <Alert
              severity="warning"
              action={
                <Button color="inherit" size="small" startIcon={<SettingsInputComponentIcon />} onClick={() => void enableRcon()} disabled={!connected}>
                  {labels.enableRcon}
                </Button>
              }
            >
              <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                {labels.rconTitle}
              </Typography>
              {labels.rconHelp}
            </Alert>
            <TextField multiline minRows={7} label={labels.message} value={message} onChange={(event) => setMessage(event.target.value)} />
            <Button startIcon={<CampaignIcon />} onClick={() => void sendAnnouncement()} disabled={!connected || !message.trim()}>
              {labels.send}
            </Button>
          </Stack>
        </Paper>
        <Paper sx={{ p: 2, border: '1px solid #26313a' }}>
          <Stack spacing={2}>
            <Stack direction="row" spacing={1} alignItems="center">
              <ScheduleIcon color="primary" />
              <Typography variant="h6" sx={{ fontWeight: 900 }}>
                {labels.schedule}
              </Typography>
            </Stack>
            <Stack direction="row" spacing={1}>
              <TextField
                type="number"
                label={labels.restartAfterMinutes}
                value={restartAfterMinutes}
                onChange={(event) => setRestartAfterMinutes(event.target.value)}
                inputProps={{ min: 1 }}
                sx={{ flex: 1 }}
              />
              <Button startIcon={<RestartAltIcon />} onClick={scheduleRestartAfter} disabled={!connected || !restartAfterMinutes}>
                {labels.scheduleAfter}
              </Button>
            </Stack>
            <TextField type="datetime-local" label={labels.restartAt} value={restartAt} onChange={(event) => setRestartAt(event.target.value)} InputLabelProps={{ shrink: true }} />
            <TextField label={labels.warningMinutes} value={warningMinutes} onChange={(event) => setWarningMinutes(event.target.value)} />
            <TextField multiline minRows={3} label={labels.restartMessage} value={restartMessage} onChange={(event) => setRestartMessage(event.target.value)} />
            <Stack direction="row" spacing={1}>
              <Button startIcon={<RestartAltIcon />} onClick={scheduleRestart} disabled={!connected || !restartAt}>
                {labels.schedule}
              </Button>
              <Button color="warning" onClick={cancelSchedule} disabled={!scheduled}>
                {labels.cancel}
              </Button>
            </Stack>
            {scheduled && (
              <Alert severity="warning">
                {new Date(scheduled.targetAt).toLocaleString()} / {scheduled.warnings.join(', ')} min
              </Alert>
            )}
          </Stack>
        </Paper>
      </Box>
      {status && (
        <Alert severity="success" sx={{ mt: 2 }}>
          {status}
        </Alert>
      )}
    </Box>
  );
}
