# dotfiles AGENTS.md

## Overview

Personal dotfiles for Linux/macOS. This is not a buildable project — configs are deployed via `./install.sh`.

## Install

- Run `./install.sh` for an interactive menu (Fedora apps, nvim, config, scripts, GPG, SSH, wallpaper, OpenCode).
- **Do not run non-interactively** — options 1 and 10 launch menus or multi-step installers.
- Backup dirs `~/.config-backup-*` are created on each run; remove with `./clean.sh`.

## Key structure

| Source | Destination | Notes |
|---|---|---|
| `config/*` (most) | `~/.$name` | Exceptions below |
| `config/htoprc` | `~/.config/htop/htoprc` | |
| `config/mpv.conf` | `~/.config/mpv/mpv.conf` | |
| `config/kdiff3rc` | `~/.config/kdiff3rc` | KDE reads it from XDG config, not `~/.kdiff3rc` |
| `config/konsole/*` | `~/.local/share/konsole/` | Konsole terminal profiles |
| `config/konsole_tabs` | `~/.konsole_tabs` | Colors each Konsole tab by project and adds `work <project>`; sourced by `config/zshrc` |
| `config/konsolerc` | `~/.config/konsolerc` | Sets default Konsole profile to `ayn.profile` |
| `nvim/` | `~/.config/nvim/` | |
| `scripts/` | `~/scripts/` | |
| `scripts/oc` | `~/.local/bin/oc` (link) | Claude-to-OpenCode executor bridge; linked by `scripts/install_ai_tools.sh` (option 4) |
| `keys/*` | `~/.ssh/` / GPG keyring | Sensitive — the repo has only public keys and `.example` files |
| `wallpapers/` | `~/.local/share/wallpapers/` | Set via `plasma-apply-wallpaperimage` |
| `config/AI_RULES.md` | `~/.claude/CLAUDE.md`, `~/.gemini/rules/global.md` (links) | Shared rules for every machine; linked by `install_config.sh` |
| `config/AI_RULES_OPENCODE.md` | Not linked | OpenCode executor rules, off by default. To turn them on, link the file to `~/.claude/rules/opencode.md` and remove the `oc` rule from `config/AI_RULES.md` |
| `config/claude/*` | `~/.claude/` | Deployed by `scripts/install_ai_tools.sh` (option 1); won't overwrite an existing `settings.json` -- job-specific settings stay local, never committed |
| `config/claude/mods/` | Claude Code plugins `oc-runs`, `copy-code`, `open-paths`, `session-bar` | Local marketplace `ayn-mods`, read in place from the repo; installed by `scripts/install_ai_tools.sh` (option 1); edit, then `/reload-plugins` |
| `config/AI_RULES.md` | `~/.gemini/rules/global.md`, `~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md` | Linked by `backup-scripts/install_config.sh`; Codex instead gets a pointer line when `AGENTS.md` already has local rules |

## Keys directory — WARNING

`keys/` contains GPG (`gpg_private_key.asc`, `gpg_public_key.asc`) and SSH (`id_ed25519`, `id_ed25519.pub`) credentials. Git tracks only the public keys and the `.example` files. `keys/.gitignore` ignores all other files, so the real private keys stay on the computer. Never add a private key with `git add -f`.

## Shell config loading order

1. `$HOME/.export` (from `config/export`) — vars like PATH, EDITOR, BAT_THEME
2. `$HOME/work/.export` — work-specific overrides (conditionally sourced)
3. oh-my-zsh
4. `$HOME/.alias` (from `config/alias`) — aliases (v→nvim, ls→lsd, cat→bat, etc.)
5. nvm
6. tmuxifier

## Git

- All commits GPG-signed (key `0D2909D6BB710138`).
- Default branch: `main`. Merge strategy: `pull.ff=only`, `rebase.autostash=true`.
- Pager: `delta` with side-by-side, Dracula theme.
- Diff/merge tool: kdiff3.
- Conditional include for `~/work/` projects: `~/.work/.gitconfig`.
- Commit template: `~/.gitmessage.txt`.
- Extensive aliases defined in `config/gitconfig` (e.g. `lg` for log graph, `undo` for soft reset, `standup` for daily log).

## Neovim (`nvim/`)

- Entrypoint: `nvim/init.lua`.
- Plugin manager: lazy.nvim (bootstrap on first run). Specs auto-imported from `nvim/lua/plugins/`.
- Config modules in `nvim/lua/config/`:
  - `lazy.lua` — bootstraps lazy.nvim, loads plugin specs
  - `keymap.lua` — leader keybindings (space leader)
  - `vim-options.lua` — editor settings
  - `find.lua` — fuzzy finding
  - `statusline.lua` — custom statusline
  - `command-palette.lua` — Ctrl+P command palette
- Leader key: `<space>` (unmaps default behavior).
- LSP servers configured: gopls, lua-language-server, bash-language-server.
- Formatters (via none-ls): stylua, shfmt, gofmt.

## Tmux (`config/tmux.conf`)

- Prefix: `C-b`. Vi mode keys. Mouse on.
- Plugins via TPM: tmux-sensible, tmux-resurrect, tmux-continuum, vim-tmux-navigator, tmux-fzf.
- `prefix+p` opens fzf-popup (toggle via `scripts/toggle_tmux_popup.sh`).
- `prefix+C-e` — session switcher via fzf popup.
- `prefix+C-f` — window switcher via fzf popup.
- `prefix+y` — copy buffer to system clipboard (xclip).
- Status bar hidden by default (`status-right` empty, toggle with `prefix+t`).

## Tools referenced

- shell: zsh + oh-my-zsh (theme: lambda)
- ls: lsd, cat: bat (gruvbox-light theme), top: btop
- tmuxifier for tmux session/window management
- fzf (zsh integration), ripgrep, delta, nvm
- Plan 9 from User Space (plan9port) at `/usr/local/plan9`

## Cleanup

`./clean.sh` removes all `~/.config-backup-*` directories.

## OpenCode config

`config/opencode.json` — local editor config with LSP (lua, bash, go) and formatters (stylua, shfmt, gofmt). Used when editing this repo.

## What this repo does NOT have

- No CI, no tests, no linter/formatter scripts (configs only).
- No build steps, no package.json, no go.mod.
