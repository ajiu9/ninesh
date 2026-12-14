# Ninesh

[![npm version](https://img.shields.io/npm/v/ninesh.svg?style=flat-square)](https://npmjs.com/package/ninesh)
[![License](https://img.shields.io/npm/l/ninesh.svg?style=flat-square)](https://github.com/ajiu9/ninesh/blob/main/LICENSE)

Ajiu9's daily shell companion — a CLI toolkit that supercharges your terminal workflow with Obsidian template generation, shell configuration, and structured repository management.

## Features

- **Obsidian Integration** — Generate daily/weekly/task templates for [Obsidian](https://obsidian.md)
- **Shell Bootstrap** — One-command setup for zsh/bash plugins (oh-my-zsh, starship, syntax highlighting, etc.)
- **Repository Manager** — Clone repos into a clean `host/user/repo` directory structure
- **Shell Manager** — Detect, list, switch, and configure shells (bash/zsh/fish)
- **Skills Sync** — Sync skills directories across applications via symlinks (Claude, Multica, WorkBuddy)
- **Auto Deploy** — GitHub webhook server for automated deployment when pushing to main
- **Self-update** — Built-in update checker with one-command upgrade

## Install

```shell
npm install -g ninesh
```

Requires Node.js 20 or newer (`engines` in `package.json`).

## Commands

```
ninesh <command> [options]
```

| Command | Description |
|---------|-------------|
| `obsidian` | Generate Obsidian templates (daily, weekly, task, empty) |
| `init` | Bootstrap zsh/bash with common plugins and aliases |
| `add` | Clone a repository into a structured directory layout |
| `shell` | Detect, list, switch, or configure your terminal shell |
| `skills` | Sync skills directories across apps via symlinks |
| `deploy` | GitHub webhook server for auto-deployment |
| `update` | Check for and install the latest version |

---

### `ninesh obsidian`

Generate Obsidian note templates from the command line.

```shell
ninesh obsidian [options]
```

| Option | Alias | Description |
|--------|-------|-------------|
| `--daily` | `-d` | Generate daily plan template |
| `--weekly` | `-w` | Generate weekly plan template |
| `--empty` | `-e` | Generate blank template |
| `--task` | `-t` | Generate task report (choices: `weekly`, `yearly`) |
| `--next` | `-n` | Generate for the next period (next day / next week) |

**Examples:**

```shell
# Daily note
ninesh obsidian -d

# Weekly plan
ninesh obsidian -w

# Task report (weekly)
ninesh obsidian -t weekly -w

# Next day's daily note
ninesh obsidian -d -n
```

**Screenshots:**

| Daily | Weekly | Task Report |
|-------|--------|-------------|
| ![daily](https://raw.githubusercontent.com/ajiu9/shell/main/static/img/obsiflow-daily.png) | ![weekly](https://raw.githubusercontent.com/ajiu9/shell/main/static/img/obsiflow-weekly.png) | ![task](https://raw.githubusercontent.com/ajiu9/shell/main/static/img/obsiflow-task-weekly.png) |

On first run, a config file is created at `~/.ninesh/.obsidian/config.json` where you can customize template paths and target directories.

---

### `ninesh init`

Bootstrap your shell environment with common plugins and handy aliases.

```shell
ninesh init [options]
```

| Option | Alias | Description |
|--------|-------|-------------|
| `--zsh` | `-z` | Add custom zsh plugins to `~/.zshrc` |
| `--bash` | `-b` | Add custom bash plugins to `~/.bashrc` |
| `--omz` | `-o` | Install oh-my-zsh plugins (autosuggestions, completions, syntax highlighting) |
| `--starship` | `-s` | Add [Starship](https://starship.rs) prompt to `~/.zshrc` |
| `--ninesh` | `-n` | Add ninesh shortcut aliases (`n`, `na`, `no`, `ni`) |
| `--jump` | `-j` | Add autojump-style directory jumping (`j`, `jd`, `jp`) |
| `--pwsh` | `-p` | Add shortcuts and directory jumping to your PowerShell `$PROFILE` |

**Examples:**

```shell
# Full zsh setup: custom plugins + omz + starship + shortcuts
ninesh init -z -o -s -n

# Bash setup
ninesh init -b -n

# Just add ninesh aliases
ninesh init -n

# Windows: PowerShell shortcuts + directory jumping
ninesh init -p
```

**What gets installed:**

| Flag | Installs |
|------|----------|
| `-z` | Custom ninesh zsh plugin (aliases, git helpers, etc.) |
| `-b` | Custom ninesh bash plugin |
| `-o` | `zsh-autosuggestions`, `zsh-completions`, `fast-syntax-highlighting` |
| `-s` | Starship prompt via `eval "$(starship init zsh)"` |
| `-n` | Shortcuts: `n` → ninesh, `na` → ninesh add, `no` → ninesh obsidian, `ni` → ninesh init |
| `-j` | Jump plugin for `~/.zshrc` or `~/.bashrc` |
| `-p` | PowerShell block in `$PROFILE`: `n`, `na`, `no`, `j`, `jd`, `jp` |

### Windows / PowerShell

`-p` asks PowerShell itself for `$PROFILE` (works with both Windows PowerShell
5.1 and PowerShell 7+), creates the file when it does not exist yet, and appends
a marker-wrapped block, so running `ninesh init -p` again replaces the block
instead of stacking duplicates.

```powershell
ninesh init -p
```

It provides:

| Command | Does |
|---------|------|
| `j` | Jump to the best matching directory (`j` alone shows the top directories) |
| `jd [n]` | Show the `n` most visited directories |
| `jp` | Purge directories that no longer exist |
| `n` / `na` / `no` | `ninesh` / `ninesh add` / `ninesh obsidian` |

Every prompt records the current directory in the background, so the jump
database fills up the same way it does with zsh and bash.

`ni` is intentionally **not** provided on PowerShell: `ni` is the built-in alias
for `New-Item`, and aliases take precedence over functions, so the definition
would be silently shadowed. Use `ninesh init` directly.

---

### `ninesh add`

Clone a repository into an organized directory structure.

```shell
ninesh add <repository-url> [options]
```

| Option | Alias | Description |
|--------|-------|-------------|
| `--base` | `-b` | Set base directory (skips interactive prompt) |

**What it does:**

Clones `https://github.com/ajiu9/ninesh` into:
```
$BASE
└── github.com
    └── ajiu9
        └── ninesh
```

**Examples:**

```shell
# Clone with interactive base directory selection
ninesh add https://github.com/user/repo.git

# Clone using a shorthand alias (configurable)
ninesh add github://user/repo

# Clone with explicit base directory
ninesh add https://github.com/user/repo.git -b ~/Projects
```

The target directory path is automatically copied to your clipboard after cloning.

---

### `ninesh shell`

Inspect and manage your terminal shells.

```shell
ninesh shell [action] [target]
```

| Action | Description |
|--------|-------------|
| `info` | Show current shell details (name, path, version, config file) |
| `list` | List all installed shells and available ones to install |
| `switch` | Change your default shell (interactive or by name) |
| `install` | Show install commands for zsh/fish on your platform |
| `config` | Configure shell plugins interactively (bash/fish supported) |

**Examples:**

```shell
# Show current shell info
ninesh shell

# List all installed shells
ninesh shell list

# Switch to zsh
ninesh shell switch zsh

# Show how to install fish
ninesh shell install fish

# Configure current shell interactively
ninesh shell config
```

---

### `ninesh skills`

Sync skills directories across applications via symlinks. Manage all your Claude, Multica, and WorkBuddy skills from a single source directory.

```shell
ninesh skills [action]
```

| Action | Description |
|--------|-------------|
| `init` | Scan installed apps, configure source and targets interactively |
| `sync` | Create/update symlinks from source to selected target directories |
| `unsync` | Remove symlinks from selected target directories |

**How it works:**

`ninesh skills sync` creates a **symlink** for each first-level subdirectory in the source directory into each target directory. Files are ignored — only directories are linked.

```
~/.claude/skills/          # source
├── graphify/
├── app-refactor/
└── tool-usage/

~/.multica/skills/         # target (after sync)
├── graphify/       → ~/.claude/skills/graphify/
├── app-refactor/   → ~/.claude/skills/app-refactor/
└── tool-usage/     → ~/.claude/skills/tool-usage/
```

**Examples:**

```shell
# First time: scan and configure
ninesh skills init

# Sync all (interactive target selection)
ninesh skills sync

# Remove all symlinks from selected targets
ninesh skills unsync
```

**Sync behavior:**

| Scenario | Behavior |
|----------|----------|
| Target already correct symlink | Skip |
| Target is a real directory | Backup (`→ name.bak`), then symlink |
| Target is a wrong symlink | Replace with correct one |
| Source adds new directory | Auto-detected, creates symlink |
| Source deletes a directory | Dead symlink cleaned up |
| Source contains files | Ignored (directories only) |
| Nothing changed | "all synced, nothing to do" |

**Configuration:**

Stored in `~/.ninesh/config.json` under the `skills` key:

```json
{
  "skills": {
    "source": "~/.claude/skills",
    "targets": {
      "claude": "~/.claude/skills",
      "multica": "~/.multica/skills",
      "workbuddy": "~/.workbuddy/skills"
    }
  }
}
```

---

### `ninesh deploy`

GitHub webhook server for automated deployment. Listens for push events and deploys your projects automatically.

```shell
ninesh deploy [action]
```

| Action | Description |
|--------|-------------|
| `init` | Initialize config and add first project interactively |
| `add` | Add a new project to deployment config |
| `list` | List all configured projects |
| `remove` | Remove a project from config |
| `start` | Start the webhook server (foreground) |

**Quick start:**

```shell
# 1. Initialize configuration
ninesh deploy init

# 2. Start the webhook server
ninesh deploy start

# 3. Configure GitHub webhook
# URL: http://your-server:3000/webhooks
# Secret: the one you set in step 1
```

**Workflow:**

1. Push to `release` branch → GitHub Actions builds → Merges to `main`
2. Push to `main` → Triggers webhook → Server pulls and deploys

**Project configuration:**

Each project has:
- `name` — Repository name (matches webhook payload)
- `sourceDir` — Where to clone/pull the repo on server
- `targetDir` — Deployment target (e.g., nginx html directory)
- `buildOutput` — Build output directory relative to sourceDir (e.g., `dist`, `packages/.vitepress/dist`)
- `gitUrl` — Git repository URL
- `branch` — Branch to deploy (default: `main`)

**Examples:**

```shell
# Initialize and add first project
ninesh deploy init

# Add another project
ninesh deploy add

# List all projects
ninesh deploy list

# Start webhook server (use systemd/pm2 for production)
ninesh deploy start

# Remove a project
ninesh deploy remove project-name
```

**Configuration:**

Stored in `~/.ninesh/deploy.json`:

```json
{
  "server": {
    "port": 3000,
    "path": "/webhooks",
    "secret": "your-webhook-secret"
  },
  "projects": [
    {
      "name": "my-site",
      "sourceDir": "/root/Code/github.com/user/my-site",
      "targetDir": "/usr/share/nginx/html/my-site",
      "buildOutput": "dist",
      "gitUrl": "https://github.com/user/my-site.git",
      "branch": "main"
    }
  ]
}
```

**Production setup:**

For production, use `systemd` or `pm2` to manage the service:

```shell
# Using pm2
pm2 start "ninesh deploy start" --name deploy
pm2 save
```

---

### `ninesh update`

Check for and install updates.

```shell
ninesh update [options]
```

| Option | Alias | Description |
|--------|-------|-------------|
| `--check` | `-c` | Only check for updates (don't install) |

**Examples:**

```shell
# Check and install latest version
ninesh update

# Only check (no install)
ninesh update -c
```

Run `ninesh update` to check for and install a newer version. (There is no background update check.)

## Configuration

Configuration files are stored under `~/.ninesh/`:

| File | Purpose |
|------|---------|
| `config.json` | Base directories, URL aliases, hooks, skills sync config |
| `shell.json` | Shell detection and configuration state |
| `jump.json` | Jump command directory database |
| `deploy.json` | Deploy server and project configuration |
| `.obsidian/config.json` | Obsidian template paths and target directories |

## Development

```shell
# Clone and install
git clone https://github.com/ajiu9/ninesh.git
cd ninesh
pnpm install

# Build
pnpm build

# Link for local development
pnpm dev
```

## License

[MIT](LICENSE)
