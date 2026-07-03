import FolderIcon from '@mui/icons-material/Folder';
import TranslateIcon from '@mui/icons-material/Translate';
import { Box, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { useI18n } from '../i18n';
import { useAppStore } from '../store/useAppStore';

export function SettingsPage() {
  const { language, t } = useI18n();
  const setLanguage = useAppStore((state) => state.setLanguage);
  const fileManagerInitialPath = useAppStore((state) => state.fileManagerInitialPath);
  const setFileManagerInitialPath = useAppStore((state) => state.setFileManagerInitialPath);

  const labels =
    language === 'ja'
      ? {
          filePathTitle: '\u30d5\u30a1\u30a4\u30eb\u30de\u30cd\u30fc\u30b8\u30e3\u30fc',
          initialPath: '\u521d\u671fPATH',
          initialPathHelp: '\u7a7a\u6b04\u306e\u5834\u5408\u306f\u3001SSH\u7ba1\u7406\u3067\u8a2d\u5b9a\u3057\u305fMinecraft root\u304b\u3089\u958b\u304d\u307e\u3059\u3002\u4f8b: /home/kobaka2424/minecraft/plugins/Skript/scripts'
        }
      : {
          filePathTitle: 'File Manager',
          initialPath: 'Initial PATH',
          initialPathHelp: 'Leave empty to open the Minecraft root configured in SSH settings. Example: /home/kobaka2424/minecraft/plugins/Skript/scripts'
        };

  return (
    <Box sx={{ height: '100%', overflow: 'auto', p: 3 }}>
      <Typography variant="h5" sx={{ fontWeight: 900, mb: 2 }}>
        {t('appSettings')}
      </Typography>
      <Stack spacing={2} sx={{ maxWidth: 640 }}>
        <Paper sx={{ p: 2, border: '1px solid #26313a' }}>
          <Stack spacing={2}>
            <Stack direction="row" spacing={1} alignItems="center">
              <TranslateIcon color="primary" />
              <Typography variant="h6" sx={{ fontWeight: 900 }}>
                {t('language')}
              </Typography>
            </Stack>
            <TextField select label={t('language')} value={language} onChange={(event) => setLanguage(event.target.value as 'ja' | 'en')}>
              <MenuItem value="ja">{t('japanese')}</MenuItem>
              <MenuItem value="en">{t('english')}</MenuItem>
            </TextField>
            <Typography variant="body2" color="text.secondary">
              {t('languageHelp')}
            </Typography>
          </Stack>
        </Paper>
        <Paper sx={{ p: 2, border: '1px solid #26313a' }}>
          <Stack spacing={2}>
            <Stack direction="row" spacing={1} alignItems="center">
              <FolderIcon color="primary" />
              <Typography variant="h6" sx={{ fontWeight: 900 }}>
                {labels.filePathTitle}
              </Typography>
            </Stack>
            <TextField
              label={labels.initialPath}
              placeholder="/home/kobaka2424/minecraft"
              value={fileManagerInitialPath}
              onChange={(event) => setFileManagerInitialPath(event.target.value)}
            />
            <Typography variant="body2" color="text.secondary">
              {labels.initialPathHelp}
            </Typography>
          </Stack>
        </Paper>
      </Stack>
    </Box>
  );
}
