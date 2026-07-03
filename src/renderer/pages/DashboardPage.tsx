import ComputerIcon from '@mui/icons-material/Computer';
import MemoryIcon from '@mui/icons-material/Memory';
import PeopleIcon from '@mui/icons-material/People';
import SpeedIcon from '@mui/icons-material/Speed';
import StorageIcon from '@mui/icons-material/Storage';
import { Box, LinearProgress, Paper, Stack, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useI18n } from '../i18n';
import { useAppStore } from '../store/useAppStore';

const metricHistory: Array<{ time: string; cpu: number; ram: number; disk: number }> = [];

function StatCard({ label, value, icon, progress }: { label: string; value: string; icon: ReactNode; progress?: number | null }) {
  return (
    <Paper sx={{ p: 2, border: '1px solid #26313a' }}>
      <Stack direction="row" alignItems="center" spacing={1}>
        {icon}
        <Typography variant="body2" color="text.secondary">
          {label}
        </Typography>
      </Stack>
      <Typography variant="h5" sx={{ mt: 1, fontWeight: 900 }}>
        {value}
      </Typography>
      {typeof progress === 'number' && <LinearProgress variant="determinate" value={Math.max(0, Math.min(progress, 100))} sx={{ mt: 1 }} />}
    </Paper>
  );
}

export function DashboardPage() {
  const { metrics, connection, refreshMetrics } = useAppStore();
  const { t } = useI18n();

  useEffect(() => {
    if (connection?.status !== 'connected') return;
    void refreshMetrics();
    const timer = window.setInterval(() => void refreshMetrics(), 8000);
    return () => window.clearInterval(timer);
  }, [connection?.status, refreshMetrics]);

  if (metrics) {
    const ramPercent = metrics.ramTotalMb ? Math.round(((metrics.ramUsedMb || 0) / metrics.ramTotalMb) * 100) : 0;
    metricHistory.push({
      time: new Date(metrics.sampledAt).toLocaleTimeString(),
      cpu: Math.round(metrics.cpuPercent || 0),
      ram: ramPercent,
      disk: metrics.diskUsedPercent || 0
    });
    if (metricHistory.length > 40) metricHistory.shift();
  }

  const ramValue = metrics?.ramTotalMb ? `${metrics.ramUsedMb} / ${metrics.ramTotalMb} MB` : t('notAvailable');
  const ramProgress = metrics?.ramTotalMb ? ((metrics.ramUsedMb || 0) / metrics.ramTotalMb) * 100 : null;

  return (
    <Box sx={{ height: '100%', overflow: 'auto', p: 3 }}>
      <Typography variant="h4" sx={{ fontWeight: 900, mb: 2 }}>
        {t('dashboard')}
      </Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(180px, 1fr))', gap: 2 }}>
        <StatCard label={t('serverStatus')} value={metrics?.status || connection?.status || t('disconnected')} icon={<ComputerIcon color="primary" />} />
        <StatCard label={t('cpuUsage')} value={metrics?.cpuPercent == null ? t('notAvailable') : `${metrics.cpuPercent.toFixed(1)}%`} icon={<SpeedIcon color="secondary" />} progress={metrics?.cpuPercent} />
        <StatCard label={t('ramUsage')} value={ramValue} icon={<MemoryIcon color="primary" />} progress={ramProgress} />
        <StatCard label={t('diskUsage')} value={metrics?.diskUsedPercent == null ? t('notAvailable') : `${metrics.diskUsedPercent}%`} icon={<StorageIcon color="warning" />} progress={metrics?.diskUsedPercent} />
        <StatCard label={t('tps')} value={metrics?.tps || t('notConfigured')} icon={<SpeedIcon color="primary" />} />
        <StatCard label={t('onlinePlayers')} value={metrics?.onlinePlayers || t('notAvailable')} icon={<PeopleIcon color="secondary" />} />
        <StatCard label={t('minecraftVersion')} value={metrics?.minecraftVersion || t('notAvailable')} icon={<ComputerIcon color="primary" />} />
        <StatCard label={t('uptimeLoad')} value={`${metrics?.uptime || t('notAvailable')} ${metrics?.loadAverage || ''}`} icon={<SpeedIcon color="warning" />} />
      </Box>
      <Paper sx={{ mt: 3, p: 2, height: 340, border: '1px solid #26313a' }}>
        <Typography variant="h6" sx={{ fontWeight: 900, mb: 1 }}>
          {t('performanceMonitor')}
        </Typography>
        <ResponsiveContainer width="100%" height="85%">
          <AreaChart data={metricHistory}>
            <XAxis dataKey="time" hide />
            <YAxis domain={[0, 100]} />
            <Tooltip />
            <Area type="monotone" dataKey="cpu" stroke="#58a6ff" fill="#1f6feb55" name="CPU %" />
            <Area type="monotone" dataKey="ram" stroke="#6fda44" fill="#2ea04355" name="RAM %" />
            <Area type="monotone" dataKey="disk" stroke="#f0b429" fill="#d2992255" name="Disk %" />
          </AreaChart>
        </ResponsiveContainer>
      </Paper>
    </Box>
  );
}
