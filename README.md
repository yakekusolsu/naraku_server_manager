# Naraku Server Manager

Windows desktop app for managing Paper, Spigot, Purpur and Folia Minecraft servers through real SSH/SFTP connections.

## Project Tree

```text
nsm/
  package.json
  package-lock.json
  tsconfig.json
  tsconfig.electron.json
  vite.config.ts
  index.html
  src/
    shared/
      types.ts
    main/
      main.ts
      preload.ts
      services/
        profileStore.ts
        sshService.ts
    renderer/
      App.tsx
      main.tsx
      styles.css
      api/
        client.ts
      components/
        Sidebar.tsx
        TopBar.tsx
      pages/
        BackupsPage.tsx
        ConsolePage.tsx
        DashboardPage.tsx
        FileManagerPage.tsx
        PluginConfigPage.tsx
        PluginsPage.tsx
        PropertiesPage.tsx
        ServersPage.tsx
      store/
        useAppStore.ts
      theme/
        theme.ts
```

## Implemented Features

- SSH profile management with password or private key authentication.
- Local credential storage encrypted by Electron `safeStorage`.
- Real `ssh2` command execution and connection testing.
- Real SFTP list, read, write, upload, download, mkdir, rename and delete.
- Server start, stop, restart and kill commands with systemd defaults.
- Real-time log streaming with `tail -F`.
- Terminal-style console with command sending, search, copy and save.
- Plugin manager for `plugins/`, including upload, download, delete, enable and disable.
- Plugin name/version extraction from `plugin.yml` or `paper-plugin.yml` inside jar files through remote `unzip`.
- VS Code-style file manager with CodeMirror YAML/JSON editing.
- GUI editor for common `server.properties` keys.
- World listing and tar.gz backup generation.
- Performance metrics from Linux commands (`systemctl`, `top`, `free`, `df`, `/proc/loadavg`).
- Japanese UI by default, with English selectable from Settings.

## Development

```bash
npm install
npm run dev
```

The dev command starts Vite on `http://127.0.0.1:5173` and launches Electron.

## Production Build

```bash
npm run build
```

## Windows EXE Build

```bash
npm run dist:win
```

Build outputs are written to:

```text
release/
  Naraku-Server-Manager-0.1.0-x64-nsis.exe
  Naraku-Server-Manager-0.1.0-x64-portable.exe
  win-unpacked/
```

## macOS DMG / PKG Build

Build this on macOS. Electron Builder cannot create real `.dmg` / `.pkg` installers from Windows.

```bash
npm install
npm run dist:mac
```

Build outputs are written to:

```text
release/
  Naraku-Server-Manager-0.1.2-arm64.dmg
  Naraku-Server-Manager-0.1.2-arm64.pkg
  Naraku-Server-Manager-0.1.2-x64.dmg
  Naraku-Server-Manager-0.1.2-x64.pkg
```

The default script creates unsigned local installers. For distribution outside your own Mac, use an Apple Developer ID certificate and notarization.

## Server Requirements

The remote Linux server should have:

- SSH enabled.
- SFTP subsystem enabled.
- Permission to read and write the Minecraft root directory.
- `tail`, `tar`, `df`, `free`, `top` and `systemctl` for full dashboard/control support.
- `unzip` for plugin metadata extraction.

If `sudo systemctl ...` requires a password, configure passwordless sudo for the selected Minecraft service commands or replace the commands in the SSH profile.
