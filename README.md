# AmirahCo CLI

[![Pilot release](https://img.shields.io/github/v/release/soin8293/AmirahCo-CLI?include_prereleases&label=pilot&color=059669)](https://github.com/soin8293/AmirahCo-CLI/releases)
[![Downloads](https://img.shields.io/github/downloads/soin8293/AmirahCo-CLI/total?color=059669)](https://github.com/soin8293/AmirahCo-CLI/releases)
[![Windows x64](https://img.shields.io/badge/Windows-x64-059669)](docs/quick-start-windows.md)
[![Documentation](https://img.shields.io/badge/docs-start_here-059669)](docs/README.md)
[![Component license notices](https://img.shields.io/badge/license-component_notices-059669)](LICENSE-SCOPE.md)

![AmirahCo CLI — AI coding and agent orchestration](assets/github/repository-hero.png)

[![Download for Windows](https://img.shields.io/badge/Download_for_Windows-EXE-059669?style=for-the-badge)](https://github.com/soin8293/AmirahCo-CLI/releases/download/v1.0.1-pilot.14/AmirahCoCLI-Pilot-1.0.1-r14-Windows-x64.exe)
[![Download ZIP](https://img.shields.io/badge/Download_ZIP-Windows_x64-059669?style=for-the-badge)](https://github.com/soin8293/AmirahCo-CLI/releases/download/v1.0.1-pilot.14/AmirahCoCLI-Pilot-1.0.1-r14-Windows-x64.zip)

AmirahCo CLI helps you plan, build and review software from your terminal. Describe a project once, refine its requirements and carry that context into coding sessions. Start with one agent or try an experimental team.

**Windows x64 pilot · [r14 release notes](docs/RELEASE-NOTES-1.0.1.md)**
[Quick start](docs/quick-start-windows.md) · [Documentation](docs/README.md) · [Troubleshooting](docs/TROUBLESHOOTING.md) · [Report a bug](https://github.com/soin8293/AmirahCo-CLI/issues/new/choose)

## What you can do

- Start a chat, reopen a session or turn an idea into a project requirements document (PRD).
- Review the plan before starting work. Control which tools can run and inspect the results.
- Follow tasks in agent tabs and return to saved work after closing the terminal.
- Review a change with the bundled code-quality skills or `/simplify`.

### Inside the CLI

| Opening menu | Elric in the terminal |
| --- | --- |
| ![AmirahCo CLI logo, globe, provider details and New project selected](assets/github/screenshots/cli-menu.png) | ![Elric drawn in emerald characters above the startup menu](assets/github/screenshots/cli-elric.png) |

[Take the screenshot tour](docs/SCREENSHOTS.md) · [Try the reading list project](#try-a-first-project) · [See how a saved draft recovers](docs/SCREENSHOTS.md#recovering-a-draft)

## Install on Windows

1. Download the EXE above and compare its SHA-256 hash with [SHA256SUMS.txt](https://github.com/soin8293/AmirahCo-CLI/releases/download/v1.0.1-pilot.14/SHA256SUMS.txt).
2. Run the EXE and confirm installation. **In r14, PowerShell can appear blank while setup verifies and extracts files.** Wait for the completion message before opening the shortcut. For the ZIP, extract the entire archive and run `install.cmd`.
3. Open **AmirahCo CLI Pilot** from the Desktop or Start menu. Choose **Add API key** and connect a supported provider.

Node.js, Git and Python are included. Setup runs per user without WSL. The installer is unsigned and Windows may display a warning. See [Windows setup](docs/quick-start-windows.md) for verification and [updates](docs/windows-updates.md) for the signed update channel.

### Windows setup preview

The **r18 preview** shows the new graphical installer. The **r14 downloads** above still use PowerShell.

| Welcome | File verification |
| --- | --- |
| ![Windows setup welcome screen with installation options](assets/github/screenshots/setup-welcome.png) | ![Setup verifying application files at 55 percent](assets/github/screenshots/setup-progress.png) |

[See the full-size installer and animation](docs/SCREENSHOTS.md#windows-setup)

### Optional tester access

Bring your own provider key or request limited access through the [tester portal](https://www.amirahco.us/ai/tester-access). Sign-in creates a request for manual review. Approved keys have usage limits and an expiry date. Replacement keys retain the remaining allowance.

Powered by [Heabsy](https://heabsy.com). [Inferbase](https://inferbase.ai) also participates in the evaluation pilot.

## Try a first project

Choose **New project** and try this prompt.

> Build a reading list that stores books locally. Let me mark books as finished and filter by status. Use one agent. Leave out accounts and deployment.

Answer the follow-up questions, review the PRD and request any changes. Once it looks right, approve it and choose **Build**. Check the result before accepting it. Use **Session history** or **Open saved project** to return later.

[Full walkthrough](docs/FIRST-PROJECT.md) · [Data and privacy](docs/DATA-AND-PRIVACY.md)

Reopening a project with unanswered questions? [See how to continue a saved draft](docs/TROUBLESHOOTING.md#an-unfinished-draft-opens-with-questions).

## Agent orchestration

A lead agent works from the reviewed plan. Experimental teams use `--agent-teams` or `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`. Permissions, provider limits and unresolved decisions can pause work. See [capabilities](docs/CAPABILITIES.md) for tested scenarios and open questions about recovery under load.

## Skills and workflows

Six built-in project skills cover context, discovery, clarification, planning, implementation and review. Three quality skills adapt Ponytail, P-Stack and Thermonuclear Code Quality Review. Use `/skills` to see the available commands. For example, ask the agent to review a diff without modifying it.

> Use amirahco-code-quality and amirahco-maintainability-review on my current diff. Report findings only.

[Skills and permissions](docs/WORKFLOWS-AND-SKILLS.md) · [Architecture and design decisions](docs/ARCHITECTURE.md)

## Source setup

See [validation results](docs/VALIDATION.md) for the difference between source tests and published downloads.

Use Node.js 24.22.1 and Bun 1.4.4. Project workflows require Python 3.11 or newer with SQLite support.

```sh
git clone https://github.com/soin8293/AmirahCo-CLI.git
cd AmirahCo-CLI
bun install --frozen-lockfile
bun run build
node bin/amirahcocli
```

For an OpenAI-compatible provider, pass `--provider-env-file` with a private file based on [the example](.env.example). The CLI does not automatically load a project's `.env`. Keep credentials out of source control.

## Contributing

Start with the [contributor guide](CONTRIBUTING.md), [development setup](docs/DEVELOPMENT.md) and [local verification steps](docs/DEVELOPMENT.md#run-relevant-checks). See the [changelog](CHANGELOG.md) for release history and [security policy](SECURITY.md) for confidential reporting.

## License and acknowledgments

AmirahCo CLI builds on [OpenClaude](https://github.com/Gitlawb/openclaude). [LICENSE](LICENSE) preserves inherited notices. [LICENSE-AMIRAHCO](LICENSE-AMIRAHCO) covers original AmirahCo additions. See [license scope](LICENSE-SCOPE.md) for component-specific terms.
