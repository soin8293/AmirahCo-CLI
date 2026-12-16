# Release and source validation

## Windows release matrix

| Build | Distribution | Verification |
|---|---|---|
| r14 | Previous Windows pilot | EXE, ZIP and checksums published. The installer launches PowerShell without a progress indicator. The signed feed and the unsigned EXE use different verification mechanisms. |
| r17 | Local wizard candidate built from `d218275` | 30 clean-install checks, 40 upgrade checks from r14 and 40 from r16 passed. Wizard suites passed 44 behavior and 31 installation checks. |
| r18 | Local wizard candidate | 54 wizard behavior checks and 31 installation checks passed with a fixture package. The full candidate passed 32 clean installation and reinstall checks, including shortcut launch and license parity. |
| r20 | Local project recovery candidate | 48 Windows checks passed, including the r14 update path, shortcut launches and preservation of unfinished work. A simulated expired key produced an explanation that survived a restart. Reopening sent no requests. |
| r21 | Local terminal color candidate | 32 Windows install and reinstall checks passed. Six themes distinguish errors, warnings, guidance, success and body text. Native tests verified all five review actions at 80×24, 100×26 and 110×32. See the [simulated failure and successful retry](SCREENSHOTS.md#recovering-a-draft). |
| r22 | [Public Windows pilot](quick-start-windows.md) | 48 checks passed for the r14 upgrade and 42 for installation over r21. The r14 updater verified the signed live feed and ZIP, then held installation during an active test session. All three public downloads matched their checksums. In a Windows pseudoterminal with an inherited `TERM=dumb` and a Windows Terminal session marker, the same validation message used the default foreground in r21 and red in r22. A saved r21 draft reopened with no AI request. Text color loss was still reported in r22. The cause on affected systems remains open. |

The packaged r18 wizard also completed installation in an isolated folder with both shortcut options and automatic launch disabled. The verification suite exercised animation, logo rendering, progress updates, interrupted installation, retry, and both launch choices. The 22 startup and updater tests passed on native Windows. This is a same-machine test.

The r17 ZIP failed the [r14 archive check](UPDATE-RELEASE-RUNBOOK.md#package-compatibility). With r18, the installed r14 update adapter staged the actual ZIP, preserved active shortcuts during staging and switched both isolated shortcuts to the new launcher during commit. The unfinished-work fixture remained unchanged. This test used local package bytes, without publishing a signed offer or performing a production download.

These results apply to the named binaries. A separate-device walkthrough, live provider access and sustained team recovery require additional testing.

## Workflow verification — December 14, 2026

For a source checkout, use [the local workflow check](DEVELOPMENT.md#run-relevant-checks). It exercises the packaged lifecycle, Windows storage and recovery, original submission retries, native startup, command selection, permission controls, mocked provider and tester flows, and updater fixtures. The separate compiled catalogue check requires nine product skills without additional tool grants.

The November AI/ML API timeout reproduced with an inherited synthetic OpenAI key. The fixture now clears inherited setup values and restores them afterward. The OAuth fixture navigates to the off-screen entry before asserting its selection. All 72 provider-manager tests passed with a synthetic inherited key. These fixes change test isolation and navigation only.

The board fixture crosses the 100-event boundary and checks a question and an answer on the second page. The Windows evidence tests exercise old receipts, delayed writes, pass after failure, restored bytes, exact acceptance and file edits after review. The legacy case simulates an unversioned receipt through the store API. It does not open an existing user database.

These checks use disposable projects. They do not establish live inference, real concurrent teams, physical installer acceptance or a published update.

## Assisted project test

The [one-agent walkthrough](live-one-agent-20261102.json) reached review after manual intervention. Missing acceptance blocked completion. The test does not establish unattended project delivery.

## Historical r8 verification — November 7, 2026

| Check | Observed result |
|---|---|
| Repository protections | GitHub reported secret scanning and push protection enabled on November 7, 2026. See [Security](../SECURITY.md#repository-protections). |
| Clean installation with spaces | Published r8 EXE/ZIP checksums and installer contents match; 30 installation checks pass across spaced extraction/install/profile/project/shortcut paths, both shortcut command lines, native version/help, icon bindings and install-over with an unchanged unfinished-work sentinel |
| Public GitHub release | Repository public; r8 is a published prerelease; anonymous EXE/ZIP checks pass and all six asset digests match prepared files |
| Signed production update | Feed signature, exact bytes, full ZIP size/hash and direct same-origin HTTPS verified |
| Actual installed upgrade | Packaged r7 client approved the production r8 download without early installation; actual staged-process crash followed by same-digest restart recovery and both fixture shortcut switches |
| State and branding preservation | Stopped intake reopens at question 3; database/history/work hashes match; CLI/UI and emerald icon bytes unchanged |
| Native commands | Installed r8 reports `1.0.1 (AmirahCo CLI)` and `AmirahCo CLI is up to date.` |
| Updater/signing regression suite | 18 tests passed, including the protected-key signing fixture and existing recovery cases |

Run `node --test tests/windows-updater.test.mjs tests/windows-update-release.test.mjs` for the source fixtures. That suite is separate from the published package tests. These results come from local verification.

Compare the published files against `SHA256SUMS.txt`. The installation tests used isolated shortcuts on one computer.

Repeat the path test with `tests/windows-clean-install.ps1`, as described in the [Windows packaging guide](../packaging/windows/README.md#clean-installation-with-spaces). A separate terminal test reached the first-run theme screen and confirmed Down changes the selection in an isolated spaced profile/project directory. This does not qualify the complete authenticated project flow, physical desktop shortcut interaction or a second Windows device. The test ran offline.

## Earlier r6 source and package tests

These are bounded source, package and fixture checks. They do not establish universally unattended project completion or owner acceptance on a separate computer.

| Check | Observed result |
|---|---|
| Isolated source dependency installation | Frozen lockfile installation passed; no blocked install script was automatically trusted |
| TypeScript | `tsc --noEmit` passed |
| CLI/SDK build | Passed, including SDK boundary/export and build guards |
| Native startup, skill pack, scoped Build guidance and teammate model contracts | 47 tests passed; 314 assertions |
| New Windows EXE extraction | Complete verified payload extracted; previous incomplete test extraction retained |
| Real installer interruption | Terminated its own fixture child during extraction before version publication; prior selection, shortcuts and saved-work bytes unchanged |
| Retry/install-over | Completed from the same interrupted state; older binaries preserved; native launcher reports 1.0.1 |
| Icon and shortcuts | Both fixture shortcuts target the quoted native launcher and approved ICO; EXE icon matches the prior qualified frame bytes |
| Saved project recovery | Same stopped intake reopened at step 3 through the existing record API; database, history fixture and unfinished-work hashes unchanged |
| Installed updater | 17 recovery tests passed against the installed r6 module; no inference or provider activation |

The installed-updater fixture run initially encountered a sandbox-only `EPERM` on a temporary atomic rename. The unchanged suite passed outside filesystem virtualization. Both results were retained; no updater guard was weakened.

An existing isolated router fixture run also reported 75 passing access-control/identity/admission/SSE tests with network disabled, no provider credentials and no production volumes. This is not a current capacity check or real partner inference test.

## Limits of the earlier tests

- Another-device installation, visible onboarding, real provider setup and delivered-project usability acceptance.
- New or renewed tester grants, an active partner pool, partner-credit availability or inference throughput.
- Authenticode signing or unlimited distribution bandwidth. The production feed and public release are now verified separately above.
- Exact selected-team, app/lead restart, channel rollover and sustained-load project completion.
- Approval of the generated repository banner or a uniform license for all inherited code.

See [release checklist](RELEASE-CHECKLIST.md), [capability boundaries](CAPABILITIES.md) and the release asset checksums.

## Documentation checks

Run `node scripts/check-release-docs.mjs --self-test` and `node scripts/check-release-docs.mjs`. These checks cover local links, headings, release references, setup commands, bundled skills and runtime pins. They do not fetch external URLs.

## Source build tests — November 26, 2026

The source checkpoint includes the accumulated tester setup/rate handling, saved-project context/PRD recovery, paging and keyboard controls, streaming-layout fixes and native Windows setup wizard. Public r14 release assets and the production update feed remain separate and unchanged.

This run used native Windows Node 24.22.1 and the pinned Bun 1.4.4: TypeScript `tsc --noEmit`, CLI/SDK build, compiled CLI `--version`, 84 targeted Bun checks across ten separately run suites, and 22 startup/updater Node checks passed. The scoped provider run covers tester-key recognition plus custom/OpenAI setup. This is not an all-repository-tests claim.

At this checkpoint, the provider tests exposed a navigation issue in a fixture and timeouts in the AI/ML API tests. See the December workflow results above for the resolution. A clean checkout also revealed that an ignore rule excluded the Plan command. The rule now applies only to the repository root.

Earlier wizard results are superseded by the version-specific checks above.
