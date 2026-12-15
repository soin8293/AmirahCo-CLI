# Public release PRD

## Workflow reliability — December 14, 2026

Source scope only. Reopen the original approved Build in its own native session and check Stop before handing off work. Keep claimed runs, waits, terminal outcomes and solo owner review from issuing another prompt. Preserve the saved activation when the user leaves during a save.

Require the latest applicable check, reviewed file contents, matching acceptance, consistent workflow verdict and all board answers for integrated completion. Replay an interrupted submission without replacing newer evidence. A separate recheck must be distinguishable even when its output is identical. Keep owner decisions separate from agent evidence.

Use the packaged runners, preserve native skill and `/simplify` selection, and provide one [repeatable source check](DEVELOPMENT.md#run-relevant-checks). See [validation](VALIDATION.md) for scope and limits. This change does not publish an installer or enable automated deployment.

## Direct download buttons — November 8, 2026

Place prominent **Download for Windows** and **Download ZIP** buttons directly below the repository graphic. Link them to the immutable published r8 EXE and Windows x64 installer ZIP; the ZIP is not described as a portable edition. Verify both badge images and anonymous download links before publication. Keep the existing setup/checksum instructions and artwork. Remove security-status badges from the header while retaining the enabled controls and their verification details in Security. No installer, release asset, update feed, account or allowance changes.

## Repository protections and badges — November 7, 2026

GitHub secret scanning and repository push protection are enabled and verified by API readback. A scanner-generated alert for the deterministic `FAKE_LONG_OPAQUE` test fixture was reviewed and resolved as `used_in_tests`, without adding exclusions. Open alerts were empty at readback. This confirms scanning activity and the enabled controls; it does not establish complete historical scan completion or a live-credential push-blocking challenge.

Seven README badges cover the actual pilot release, download count, Windows x64, documentation, both enabled controls and component-license notices. Release/download values are live; the two protection badges record the dated configuration verification documented in [Security](../SECURITY.md#repository-protections). No CI/coverage claim is added while Actions remains disabled. Keep badges aligned with verified state. The installer, published release/tag, signed updater, application UI/state, services and allowances remain unchanged.

## Public r8 publication — November 7, 2026

The owner explicitly authorized public repository visibility and publishing r8 with the Windows EXE, ZIP and checksums. The repository is public and `v1.0.1-pilot.8` is published as a tester prerelease. Anonymous EXE/ZIP download HEAD checks succeed, public checksum bytes match, and all six server asset digests agree with the preserved prepared artifacts. Earlier source/history/candidates remain; Actions stays disabled, the signed website updater remains active, and no provider/router/account/grant/allowance changes are included. Publication does not close separate-device or broader capability receiving gates.

## User experience

Windows users install and open AmirahCo CLI, configure their own supported provider key, then choose new chat, guided new project or saved work. The logo, globe, info table, scrolling/history and native menus/tabs remain. Guided intake produces context and a reviewable PRD; approval remains separate from Build. Build starts the next eligible work step without another activation message.

## Workflow and autonomy

Reuse native sessions/tools/permissions and the existing Foundry lifecycle. Context-backed reversible decisions within approved scope should not need routine owner questions. Record assumptions and observed failures. Stop, unclear authority, missing credentials, exhausted credit, unresolved effects, material scope changes and final owner acceptance remain genuine holds. One selected agent means one total. Larger teams must use the selected total and no hidden reviewers.

## Release gates

1. BYOK first-run setup and optional hosted-account access stay separate; no owner key or private operational state ships.
2. Current source, build inputs, notices, Windows artifact hashes and capability claims agree. No automatic publication or merge.
3. Manual tester approval, caps, expiry, revocation, replacement and contention pass without granting hidden allowance.
4. Saved intake, sessions, Stop and unfinished work survive install-over and interrupted update. No replay of uncertain external actions.
5. One-agent and selected-team project qualification must close the applicable actual evidence gaps before broad hands-free claims.
6. Partner evaluation reporting is aggregate and content-free; no automatic email sending or billing/fallback changes.
7. License, signing, complete production upgrade and fresh-device receiving dispositions precede public release.

The maintained private project PRD remains the detailed engineering authority. This public view intentionally excludes private partner correspondence, credentials, account records and infrastructure administration details.

## Update delivery gate — November 7, 2026

Reuse the implemented native notification, explicit Install/Later and safe-launch recovery flow. Each successor needs a monotonic release sequence, inspected package identity/hash, pinned Ed25519 signature, same-origin direct HTTPS package/feed and receiving evidence. Maintainer tooling prepares the signed feed locally; package publication precedes atomic feed publication. Keep a manual installer link for inactive/older clients. See [delivery runbook](UPDATE-RELEASE-RUNBOOK.md).

The first publicly distributed update-enabled installer must already contain the approved feed and public trust key. Current r6 has neither and requires a one-time manual successor installation. Production signing/feed provisioning, complete HTTPS package receiving and fresh-device acceptance remain open. No new channel or release is activated by this amendment. Existing UI, stores, Stop and unfinished work are unchanged.

## UPDATE-062 — owner-authorized production update delivery

The r8 successor now bundles the public Ed25519 verification key and same-origin production feed. Its original installer ZIP and checksums are available under `https://www.amirahco.us/cli-updates/`. The private signer is stored outside Git and packages using Windows DPAPI CurrentUser and owner/SYSTEM-only ACLs. The first preview's standalone EXE was rejected by the existing Firebase Spark plan; a new ZIP-only candidate uses the existing supported installer format without changing billing. The prior installer and failed preview candidate remain preserved.

Existing UI/CLI and emerald icon bytes are reused. Native Install/Later, live-session holds and original-digest recovery remain in force; r6 clients require one manual install-over to gain update trust. All 149 previously hosted file hashes and their existing configuration are preserved; no unpublished analytics/access-status candidates, allowance renewals, router edits or provider calls are included. Production HTTPS feed signature, full ZIP size/hash and unchanged public pages pass receiving. Independent Windows-device UI acceptance remains separate. This amendment supersedes UPDATE-061's channel-provisioning hold only, not unrelated release/Done/Q gates.

Installed production receiving passed: the packaged r7 client downloaded and approved the real HTTPS r8 package without immediate installation. An actual child-process exit after native staging left the old shortcuts selected. Restart recovered the original digest, committed both isolated shortcuts, reported native version `1.0.1 (AmirahCo CLI)` and an up-to-date feed, and preserved/reopened the same stopped intake at question 3 with unchanged history/unfinished-work bytes. The external fixture reader initially lacked Koffi resolution; final readback used the installed app's bundled Node/Koffi without reinstalling or replaying the committed action. No fresh-device or physical UI acceptance is inferred from this same-machine receiving.


## Windows window branding — November 16, 2026

Source implementation applies the official white-on-emerald window icon through the native Windows launcher while preserving desktop artwork, existing sessions and environment overrides. Acceptance requires actual small/large window-icon readback after a native title change, spaced-path/TTY receiving and no duplicate session after an uncertain handoff. Five focused checks and the live Windows fixture passed; local install receiving is recorded in [window branding](windows-terminal-window-icon.md). Default Terminal profiles, public r8 assets and the production update feed are unchanged. Fresh-device and owner visual acceptance remain separate.


## r14 Windows delivery — November 16, 2026

The immutable r14 EXE, ZIP and checksums are public on GitHub. Complete anonymous downloads match the approved hashes. The same-origin ZIP was verified before atomically activating the signed sequence-14 feed using the existing r8 trust key/schema. All 152 prior website paths retain their hashes except the intended feed replacement; two versioned package paths were added and Hosting configuration is unchanged. The native r8 client accepts the live offer and verifies its actual download. Session-hold/recovery receiving is isolated from owner state; existing sessions, work, manual access approval and allowances remain protected. No allowance renewals, router changes or forced restarts. See [update delivery](UPDATE-RELEASE-RUNBOOK.md).

## Source checkpoint — November 26, 2026

Commit the accumulated native intake/context recovery, PRD-review paging, permission-key compatibility, hosted tester setup/rate handling, streaming layout and Windows setup-wizard changes. Keep the existing TUI, native session/permission boundaries, Stop precedence and unfinished work. The latest source may advance independently of the public Windows installer.

New installer acceptance includes a distinct release identity and qualification from the prior public release, not only clean installation and reinstalling identical bytes. The unpublished r15 candidate passed local wizard, collision refusal, interrupted-install retry and actual r14-to-r15 fixture receiving. Physical owner retry and fresh-device acceptance remain open. The production update feed and published r14 assets are not changed by a source-code push.

Confirm context saves the displayed answers and requests a PRD draft automatically. Approval must still bind the actual current PRD, and Build remains an explicit native action. Generic chat instructions cannot substitute for those records. Confirmed pre-admission tester rate denials may retry through the existing cancellation-aware path; exhausted allowances and uncertain admitted effects may not. No quota or provider-cap increase is part of this checkpoint.

This checkpoint does not claim completion of all one-agent/team project acceptance gates or general hands-free delivery. Validation is recorded in the existing validation guide; current feature status and release gates above continue to apply.
