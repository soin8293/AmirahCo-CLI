# Native Windows launcher

The Windows launcher starts Node.js directly without requiring WSL or a Linux provider bridge.

## Entry and configuration

The portable launcher is `bin/amirahcocli.cmd`. It uses a colocated `bin/node.exe`
when present, otherwise native `node.exe` on PATH, and requires Node 22+. A missing
runtime produces an actionable error. It inherits the caller's terminal, working
directory and arguments, disables CMD delayed expansion and returns the actual
application exit code. A configured [Windows Terminal profile](windows-terminal-window-icon.md) can open a dedicated window for interactive launches.
The normal Node bin entry applies the same Windows defaults to npm shims too.

Without an explicit OPENCLAUDE_CONFIG_DIR, native configuration uses
`%LOCALAPPDATA%\AmirahCo CLI\config`. Existing explicit configuration, provider
variables, model, Python selection, permission flags and session/resume arguments
are preserved. No API key is copied from WSL and no provider is silently selected.
A fresh native configuration follows the existing first-run theme/account setup;
existing native settings are reused. The Linux development state and sessions
remain intact and separate; they are not automatically migrated or advertised as
native Windows session history. Native project records retain their existing
`%LOCALAPPDATA%\AmirahCo CLI\state\projects` default.

A no-argument interactive launch requests the existing home questions. Resumes,
management commands and prompts do not acquire an extra home overlay. A no-argument
piped launch fails clearly; use --print for scripted input. The existing loading
bar retains its TTY/CI/local-command gates and exclusive handoff to the native UI.

For a packaged installation, use the Desktop or Start menu shortcut. For a checkout, use [source setup](../README.md#source-setup). The launcher accepts explicit `AMIRAHCO_SKILL_ROOTS` and validates Windows paths before loading skills.

## Verification

Windows startup/launcher tests: 12 pass, one existing Linux-only controller-timeout
case skipped. They exercise the actual CMD wrapper and Node heap relaunch, spaces,
apostrophes/metacharacters, original cwd/arguments/config/status, missing Node,
compiled --version/--help, keyless/offline local inspection and safe piped refusal.
The actual CMD tests restrict PATH to native Node, without a WSL executable.
Linux startup regression: 11 pass, two Windows-only CMD cases skipped. The original
Linux bounded-controller test remains active. Native Windows Build/storage/recovery:
45 pass, no exclusions, including interrupted saves, Stop/resume and original run
reopening.

A separate terminal test displayed the startup artwork and accepted theme selection. It did not verify provider sign-in or graceful exit through the terminal adapter. See [current installation tests](VALIDATION.md).
