# Windows package

## Native setup wizard (unpublished candidate)

The EXE guides users through license review, installation location and shortcut preferences. It starts PowerShell without a console and reports the current stage and progress in the wizard. **Launch AmirahCo CLI** opens the installed application. Clear the launch option to finish without opening it.

The build uses the existing [Elric mask](../../src/components/LogoV2/elricMatrixMask.json) and the embedded 96-pixel frame of the official terminal icon. No artwork is downloaded. Elric stays static in high contrast or when Windows menu animation is disabled. The desktop shortcut keeps its original icon.

Back preserves choices. Cancel exits before installation. During installation, navigation and closing are disabled to prevent duplicate dispatch. A failure returns a nonzero exit status unless an explicit retry succeeds.

The wizard reuses the existing payload/hash and per-file verification, versioned per-user installation, emerald shortcut icon and `--extract-only` update contract. Unchecked shortcuts leave existing shortcuts unchanged. Choose a full local application folder; drive-relative paths and `%` characters are rejected before installation because CMD expands percent expressions in launch paths. Existing profiles, sessions and projects remain outside replaced binaries. Installing does not grant hosted API access or accept separate hosted-service terms.

Every changed application payload needs a distinct release identity. If a version directory contains different bytes, use a new sequence and keep the installed version intact. Same-version collisions now explain the problem, and failure details can be copied from the setup screen or read from `%TEMP%\AmirahCoCLI-setup-<id>\setup-error.txt` (the extraction directory has a current-user-only ACL).

The [r14 updater requires a separate compatibility check](../../docs/UPDATE-RELEASE-RUNBOOK.md#package-compatibility). The ZIP remains the advanced scripted installer (`install.cmd` / `install.ps1`), with the same license notices appended to `README.txt`. Its optional `-NoDesktopShortcut`, `-NoStartMenuShortcut` and `-ReportProgress` switches do not change existing default callers. The interactive acceptance page belongs to the EXE; the script has no simulated click-through acceptance.

Run the bounded wizard integration test with Windows PowerShell 5.1:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\windows-setup-wizard.ps1 -FixtureRoot 'C:\Test Workspaces\New Wizard Fixture'
```

It compiles the actual C# wizard against a synthetic verified package, drives its own controls, renders offscreen screenshots, exercises real installation and launch/shortcut commands, and kills a bounded extraction before retrying. All destinations are fixture-owned, launch tests use a synthetic command, and no provider request is made. Keep the ordinary clean-install and updater checks as separate evidence. Same-machine tests and offscreen renders do not establish fresh-device or hands-on usability. Local packages with an existing release sequence are development candidates only; choose a new release identity before any later publication. This change does not publish or modify the production update feed.

The reviewed native Windows x64 EXE and ZIP are staged as release assets, not Git blobs. The public candidate manifest records their exact hashes. Source builds use Node.js 22+ and Bun; no WSL is required for the Windows app.

The existing installer verifies its payload and per-file manifest, installs side by side per user, then updates Desktop/Start-menu shortcuts using the approved emerald icon. Native Node, Python and Git runtimes are bundled in the installer with their own notices. Profiles/projects live outside replaced binaries.

## Build a candidate

First build the source with the qualified versions in `.node-version` and `.bun-version`. On Windows, run:

```powershell
./packaging/windows/build.ps1 -BaseArchive 'C:\packages\AmirahCoCLI-Pilot-1.0.0-r5-Windows-x64.zip' -OutputDirectory 'C:\packages\candidate'
```

The runtime base is a separate release asset named `AmirahCoCLI-Pilot-1.0.0-r5-Windows-x64.zip`; its exact outer and payload hashes are pinned in `runtime-base.json`. It supplies the qualified native Node/Python/Git runtimes and notices. The recipe overlays the current built CLI, SDK, scripts and assets, updates the file manifest, and emits EXE/ZIP/checksums. It uses Windows PowerShell, .NET ZIP APIs and the installed .NET Framework C# compiler. It does not fetch credentials or publish anything. Packaging bytes are reproducible inputs; the EXE build itself is not claimed bit-reproducible.

The published r14 package has an active signed update channel. Preserve its public trust policy when preparing a successor; never add the production signing secret to Git or copy private machine settings into a package. Independent Windows installation tests are required before publishing a successor.

For subsequent versions, follow the [update delivery runbook](../../docs/UPDATE-RELEASE-RUNBOOK.md). `prepare-update.mjs` inspects the actual successor ZIP, signs its identity/hash using an external Ed25519 key, and checks acceptance with the shipped verifier. It writes a new feed file locally and never publishes it.

## Clean installation with spaces

Run the installation test script in Windows PowerShell 5.1 with a release directory containing the EXE, ZIP and `SHA256SUMS.txt`, and a previously nonexistent fixture folder:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\windows-clean-install.ps1 -ReleaseDirectory 'C:\Release Packages\r8' -FixtureRoot 'C:\Test Workspaces\AmirahCo Clean Install'
```

It verifies both package checksums and matching EXE/ZIP installer contents, then exercises clean installation, the native CMD launcher, both actual shortcut commands, emerald icon bindings and install-over. Extraction, installation, project, profile and shortcut paths contain spaces. Owner shortcuts are never selected as destinations. A synthetic unfinished-work file must remain unchanged. The test writes `receiving.json` inside the fixture. After an automated run, it removes only its extracted installer and installed-program copies; receipts, project files and profiles remain. This also applies after failure, with the original error retained in the receipt. Use a new fixture for every run; do not delete existing user state to retry.

Add `-KeepFixture` when the installed test client or a failed extraction is needed for subsequent manual inspection. Without that switch, retained test shortcuts document the tested bindings but their temporary program targets have been removed. Cleanup refuses unmarked roots and payload trees containing reparse points. Published packages and ordinary user installations are unaffected by this test-script change. Use a reasonably short fixture root: Windows PowerShell 5.1 ZIP extraction can fail when a root plus a bundled member exceeds legacy path limits.

The command checks use Windows process arguments directly rather than passing nested CMD quotes through PowerShell's argument conversion. This is a same-machine fixture; it does not replace a fresh-device interactive installation or provider test.

The build runs [archive inspection](inspect-update.ps1) before writing checksums. The r14 client accepts exactly `payload.zip`, `install.ps1`, `install.cmd` and `README.txt`. The package test checks the ZIP notices against the EXE resource. With r14 as the previous release, it also runs the installed updater's Stage and Commit operations against isolated shortcut destinations.

To qualify a successor over the actual previous release, add `-PreviousReleaseDirectory 'C:\Release Packages\r14'`. The test verifies that prior EXE's checksum, actually installs it in the isolated fixture, then exercises successor installation and repeat installation. It checks distinct application directories and unchanged prior package/CLI bytes alongside normal shortcut and unfinished-work checks. A same-version repeat of identical bytes alone does not qualify this upgrade path. Guarded cleanup also removes the fixture-owned previous extraction folder.
