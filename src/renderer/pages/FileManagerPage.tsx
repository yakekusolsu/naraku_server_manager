import CreateNewFolderIcon from '@mui/icons-material/CreateNewFolder';
import DeleteIcon from '@mui/icons-material/Delete';
import DownloadIcon from '@mui/icons-material/Download';
import DriveFileRenameOutlineIcon from '@mui/icons-material/DriveFileRenameOutline';
import FolderIcon from '@mui/icons-material/Folder';
import InsertDriveFileIcon from '@mui/icons-material/InsertDriveFile';
import SaveIcon from '@mui/icons-material/Save';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { json } from '@codemirror/lang-json';
import { yaml } from '@codemirror/lang-yaml';
import { Box, Button, IconButton, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material';
import CodeMirror from '@uiw/react-codemirror';
import { useEffect, useMemo, useState } from 'react';
import type { FileEntry } from '../../shared/types';
import { formatBytes, nsm, remoteJoin } from '../api/client';
import { useI18n } from '../i18n';
import { useAppStore } from '../store/useAppStore';

function editorExtensions(filePath: string) {
  if (filePath.endsWith('.json')) return [json()];
  if (/\.(yml|yaml)$/i.test(filePath)) return [yaml()];
  return [];
}

export function FileManagerPage() {
  const {
    activeServerId,
    profiles,
    connection,
    fileManagerInitialPath,
    fileManagerPaths,
    setFileManagerPath,
    setError
  } = useAppStore();
  const { language, t } = useI18n();
  const active = useMemo(() => profiles.find((profile) => profile.id === activeServerId), [profiles, activeServerId]);
  const startPath = useMemo(() => fileManagerInitialPath.trim() || active?.rootPath || '/', [fileManagerInitialPath, active?.rootPath]);
  const rememberedPath = activeServerId ? fileManagerPaths[activeServerId] : undefined;
  const [currentPath, setCurrentPathState] = useState(rememberedPath || startPath);
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [openPath, setOpenPath] = useState('');
  const [content, setContent] = useState('');
  const [createMode, setCreateMode] = useState<'file' | 'folder' | null>(null);
  const [createName, setCreateName] = useState('');
  const connected = connection?.status === 'connected' && activeServerId;

  const setCurrentPath = (path: string) => {
    setCurrentPathState(path);
    if (activeServerId) {
      setFileManagerPath(activeServerId, path);
    }
  };

  useEffect(() => {
    setCurrentPathState(rememberedPath || startPath);
  }, [activeServerId, startPath]);

  const refresh = async (nextPath = currentPath) => {
    if (!activeServerId) return;
    try {
      setEntries(await nsm.sftp.list(activeServerId, nextPath));
      setCurrentPath(nextPath);
    } catch (error) {
      setError((error as Error).message);
    }
  };

  useEffect(() => {
    if (connected) void refresh(rememberedPath || startPath);
  }, [connected, activeServerId, startPath]);

  const openEntry = async (entry: FileEntry) => {
    if (!activeServerId) return;
    if (entry.type === 'directory') {
      await refresh(entry.path);
      return;
    }
    try {
      const result = await nsm.sftp.read(activeServerId, entry.path);
      setOpenPath(result.path);
      setContent(result.content);
    } catch (error) {
      setError((error as Error).message);
    }
  };

  const save = async () => {
    if (!activeServerId || !openPath) return;
    await nsm.sftp.write(activeServerId, openPath, content);
  };

  const upload = async (files: FileList) => {
    if (!activeServerId) return;
    for (const file of Array.from(files)) {
      await nsm.sftp.upload(activeServerId, nsm.sftp.getPathForFile(file), remoteJoin(currentPath, file.name));
    }
    await refresh();
  };

  const showCreateBar = (mode: 'file' | 'folder') => {
    setCreateMode(mode);
    setCreateName('');
  };

  const cancelCreate = () => {
    setCreateMode(null);
    setCreateName('');
  };

  const createEntry = async () => {
    if (!activeServerId || !createMode) return;
    const name = createName.trim();
    if (!name || name.includes('/')) return;
    const targetPath = remoteJoin(currentPath, name);
    try {
      if (createMode === 'folder') {
        await nsm.sftp.mkdir(activeServerId, targetPath);
      } else {
        await nsm.sftp.write(activeServerId, targetPath, '');
        setOpenPath(targetPath);
        setContent('');
      }
      cancelCreate();
      await refresh();
    } catch (error) {
      setError((error as Error).message);
    }
  };

  const rename = async (entry: FileEntry) => {
    if (!activeServerId) return;
    const name = window.prompt(t('newName'), entry.name)?.trim();
    if (!name || name === entry.name) return;
    await nsm.sftp.rename(activeServerId, entry.path, remoteJoin(currentPath, name));
    await refresh();
  };

  const remove = async (entry: FileEntry) => {
    const message = language === 'ja' ? `${entry.name} \u3092\u524a\u9664\u3057\u307e\u3059\u304b\uff1f` : `Delete ${entry.name}?`;
    if (!activeServerId || !window.confirm(message)) return;
    await nsm.sftp.remove(activeServerId, entry.path);
    await refresh();
  };

  const parent = currentPath === '/' ? '/' : currentPath.replace(/\/+$/, '').split('/').slice(0, -1).join('/') || '/';

  return (
    <Box sx={{ height: '100%', display: 'grid', gridTemplateColumns: '48% 52%', minWidth: 0 }}>
      <Box sx={{ p: 2, overflow: 'hidden', display: 'flex', flexDirection: 'column', borderRight: '1px solid #26313a' }}>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
          <Typography variant="h5" sx={{ fontWeight: 900 }}>
            {t('fileManager')}
          </Typography>
          <TextField size="small" value={currentPath} onChange={(event) => setCurrentPath(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && void refresh()} sx={{ flex: 1 }} />
          <Button onClick={() => refresh(parent)} disabled={!connected}>
            {t('up')}
          </Button>
        </Stack>
        <Stack direction="row" spacing={1} sx={{ mb: 1 }}>
          <Button size="small" startIcon={<CreateNewFolderIcon />} onClick={() => showCreateBar('folder')} disabled={!connected}>
            {language === 'ja' ? '\u30d5\u30a9\u30eb\u30c0\u8ffd\u52a0' : 'Add folder'}
          </Button>
          <Button size="small" startIcon={<InsertDriveFileIcon />} onClick={() => showCreateBar('file')} disabled={!connected}>
            {language === 'ja' ? '\u30d5\u30a1\u30a4\u30eb\u8ffd\u52a0' : 'Add file'}
          </Button>
          <Button size="small" component="label" startIcon={<UploadFileIcon />} disabled={!connected}>
            {t('upload')}
            <input hidden multiple type="file" onChange={(event) => event.target.files && void upload(event.target.files)} />
          </Button>
        </Stack>
        {createMode && (
          <Paper sx={{ p: 1, mb: 1, border: '1px solid #26313a' }}>
            <Stack direction="row" spacing={1} alignItems="center">
              <TextField
                autoFocus
                size="small"
                label={
                  createMode === 'file'
                    ? language === 'ja'
                      ? '\u30d5\u30a1\u30a4\u30eb\u540d\uff08\u4f8b: config.yml / test.sk\uff09'
                      : 'File name (example: config.yml / test.sk)'
                    : language === 'ja'
                      ? '\u30d5\u30a9\u30eb\u30c0\u540d'
                      : 'Folder name'
                }
                value={createName}
                onChange={(event) => setCreateName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void createEntry();
                  if (event.key === 'Escape') cancelCreate();
                }}
                sx={{ flex: 1 }}
              />
              <Button size="small" onClick={() => void createEntry()} disabled={!createName.trim()}>
                {language === 'ja' ? '\u4f5c\u6210' : 'Create'}
              </Button>
              <Button size="small" color="inherit" onClick={cancelCreate}>
                {language === 'ja' ? '\u30ad\u30e3\u30f3\u30bb\u30eb' : 'Cancel'}
              </Button>
            </Stack>
          </Paper>
        )}
        <Paper sx={{ flex: 1, overflow: 'auto', border: '1px solid #26313a' }}>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell>{t('name')}</TableCell>
                <TableCell>{t('size')}</TableCell>
                <TableCell>{t('modified')}</TableCell>
                <TableCell align="right">{t('actions')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {entries.map((entry) => (
                <TableRow key={entry.path} hover>
                  <TableCell onDoubleClick={() => void openEntry(entry)} sx={{ cursor: 'pointer' }}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      {entry.type === 'directory' ? <FolderIcon color="primary" fontSize="small" /> : <InsertDriveFileIcon fontSize="small" />}
                      <span>{entry.name}</span>
                    </Stack>
                  </TableCell>
                  <TableCell>{entry.type === 'directory' ? '-' : formatBytes(entry.size)}</TableCell>
                  <TableCell>{new Date(entry.modifiedAt).toLocaleString()}</TableCell>
                  <TableCell align="right">
                    <Tooltip title={t('rename')}>
                      <IconButton size="small" onClick={() => void rename(entry)}>
                        <DriveFileRenameOutlineIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    {entry.type !== 'directory' && (
                      <Tooltip title={t('download')}>
                        <IconButton size="small" onClick={() => activeServerId && void nsm.sftp.download(activeServerId, entry.path)}>
                          <DownloadIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    )}
                    <Tooltip title={t('delete')}>
                      <IconButton size="small" color="error" onClick={() => void remove(entry)}>
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Paper>
      </Box>
      <Box sx={{ p: 2, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        <Stack direction="row" alignItems="flex-start" spacing={1.5} sx={{ mb: 1, minWidth: 0 }}>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography
              variant="h6"
              title={openPath || t('editor')}
              sx={{
                fontWeight: 900,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                maxWidth: '100%'
              }}
            >
              {openPath || t('editor')}
            </Typography>
          </Box>
          <Button sx={{ flexShrink: 0 }} startIcon={<SaveIcon />} onClick={save} disabled={!openPath}>
            {t('save')}
          </Button>
        </Stack>
        <Paper className="file-editor-panel" sx={{ flex: 1, minHeight: 0, overflow: 'hidden', border: '1px solid #26313a' }}>
          <CodeMirror
            className="file-editor-codemirror"
            value={content}
            height="100%"
            theme="dark"
            extensions={editorExtensions(openPath)}
            onChange={setContent}
            basicSetup={{ lineNumbers: true, foldGutter: true }}
            style={{ height: '100%', overflow: 'hidden' }}
          />
        </Paper>
      </Box>
    </Box>
  );
}
