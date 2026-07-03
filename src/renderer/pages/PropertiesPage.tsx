import SaveIcon from '@mui/icons-material/Save';
import { Box, Button, FormControlLabel, MenuItem, Paper, Stack, Switch, TextField, Typography } from '@mui/material';
import { useEffect, useState } from 'react';
import type { PropertiesMap } from '../../shared/types';
import { nsm } from '../api/client';
import { useI18n } from '../i18n';
import { useAppStore } from '../store/useAppStore';

const fields: Array<{ key: string; labelKey: 'maxPlayers' | 'difficulty' | 'pvp' | 'viewDistance' | 'simulationDistance' | 'onlineMode'; type: string; options?: string[] } | { key: 'motd'; label: 'MOTD'; type: string; options?: string[] }> = [
  { key: 'motd', label: 'MOTD', type: 'text' },
  { key: 'max-players', labelKey: 'maxPlayers', type: 'number' },
  { key: 'difficulty', labelKey: 'difficulty', type: 'select', options: ['peaceful', 'easy', 'normal', 'hard'] },
  { key: 'pvp', labelKey: 'pvp', type: 'boolean' },
  { key: 'view-distance', labelKey: 'viewDistance', type: 'number' },
  { key: 'simulation-distance', labelKey: 'simulationDistance', type: 'number' },
  { key: 'online-mode', labelKey: 'onlineMode', type: 'boolean' }
];

export function PropertiesPage() {
  const { activeServerId, connection, setError } = useAppStore();
  const { t } = useI18n();
  const [values, setValues] = useState<PropertiesMap>({});
  const connected = connection?.status === 'connected' && activeServerId;

  const load = async () => {
    if (!activeServerId) return;
    try {
      setValues(await nsm.minecraft.properties(activeServerId));
    } catch (error) {
      setError((error as Error).message);
    }
  };

  useEffect(() => {
    if (connected) void load();
  }, [connected, activeServerId]);

  const save = async () => {
    if (!activeServerId) return;
    try {
      await nsm.minecraft.saveProperties(activeServerId, values);
    } catch (error) {
      setError((error as Error).message);
    }
  };

  return (
    <Box sx={{ height: '100%', overflow: 'auto', p: 3 }}>
      <Stack direction="row" alignItems="center" sx={{ mb: 2 }}>
        <Typography variant="h5" sx={{ fontWeight: 900 }}>
          Server.properties GUI
        </Typography>
        <Button sx={{ ml: 'auto' }} onClick={load} disabled={!connected}>
          {t('reload')}
        </Button>
        <Button sx={{ ml: 1 }} startIcon={<SaveIcon />} onClick={save} disabled={!connected}>
          {t('save')}
        </Button>
      </Stack>
      <Paper sx={{ p: 2, border: '1px solid #26313a', maxWidth: 820 }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(260px, 1fr))', gap: 2 }}>
          {fields.map((field) => {
            if (field.type === 'boolean') {
              return (
                <FormControlLabel
                  key={field.key}
                  control={<Switch checked={values[field.key] === 'true'} onChange={(event) => setValues({ ...values, [field.key]: String(event.target.checked) })} />}
                  label={'label' in field ? field.label : t(field.labelKey)}
                />
              );
            }
            return (
              <TextField
                key={field.key}
                select={field.type === 'select'}
                type={field.type === 'number' ? 'number' : 'text'}
                label={'label' in field ? field.label : t(field.labelKey)}
                value={values[field.key] || ''}
                onChange={(event) => setValues({ ...values, [field.key]: event.target.value })}
              >
                {field.options?.map((option) => (
                  <MenuItem value={option} key={option}>
                    {option}
                  </MenuItem>
                ))}
              </TextField>
            );
          })}
        </Box>
      </Paper>
    </Box>
  );
}
