# Windows updates

The [r22 Windows pilot](quick-start-windows.md) includes the public verification key and signed update feed. Earlier r6 installations need a manual upgrade to r22 to enable this channel. The installer itself is unsigned.

## User flow

- `amirahcocli update` checks the AmirahCo release channel. It never installs or delegates to npm, a system package manager or an older distribution service.
- `/update` opens the existing native arrow-key selection UI. Review the version, numeric release number and notes. **Later** is the safe default. **Install update on next safe launch** downloads and verifies the package, records approval, and returns to the current session.
- Close sessions normally. A fresh no-argument Windows launch reconciles the approved update before opening the native UI. Observable live sessions hold installation. Explicit resume/print/local management invocations do not apply an update. Native session recovery, saved Stop state and unfinished project work retain their existing rules.
- Startup loading feedback remains active while installation is attempted. A failed update keeps the current version available. Updates do not restart active sessions or resubmit prompts.

Source checkouts containing `.git` never update themselves through this installer path.

## Release contract

`assets/update-policy.json` is bundled trust configuration: product `amirahco-cli`, channel `pilot`, platform `windows-x64`, numeric current `sequence`, supported `stateSchema`, HTTPS `feed`, and a list of `{id, publicKey}` Ed25519 public keys. Only public verification material belongs in the package. Private signing keys stay outside source, packages and Git. No project file or environment variable can redirect the feed or add a trusted key.

The HTTPS feed returns `{keyId, payload, signature}`. `payload` is base64 of the exact UTF-8 JSON bytes; `signature` is base64 Ed25519 signature over those bytes. The verified payload contains:

```json
{
  "product": "amirahco-cli",
  "channel": "pilot",
  "platform": "windows-x64",
  "sequence": 6,
  "version": "1.0.1",
  "directory": "1.0.1-pilot.6",
  "stateSchema": 1,
  "url": "https://YOUR_APPROVED_RELEASE_ORIGIN/package.zip",
  "sha256": "64 lowercase hexadecimal characters",
  "bytes": 123456,
  "unpackedBytes": 654321,
  "notes": "Changes users can expect.",
  "expiresAt": "2030-01-01T00:00:00.000Z"
}
```

This is a format example, not a configured endpoint or a valid signed release. The package URL must share the feed's origin; redirects, credentials in URLs, incompatible schemas/platforms, expired new offers, stale sequences, conflicting content at a sequence, unknown keys and invalid signatures are rejected. Runtime version and installer directory are separate, explicit fields. Numeric sequence orders revisions even when two packages display the same runtime version.

The r14 updater requires exactly `payload.zip`, `install.ps1`, `install.cmd`, `README.txt`. Its signed hash/size bind the whole archive. The installer must accept explicit InstallRoot/DesktopPath/StartMenuPath/ReceiptPath and return the existing installed receipt. The new app's policy must match the approved product, channel, platform, sequence and state schema, preserve the feed, and retain a trusted verification key. The r18 candidate includes the license notices inside `README.txt` to preserve this layout. See [archive compatibility](UPDATE-RELEASE-RUNBOOK.md#package-compatibility) before using a standalone installer ZIP for delivery.

Automatic checks run outside the model loop, with a five-second metadata timeout, five-minute cache/retry suppression shared across launches and a 30-minute in-session interval. Explicit review bypasses that cache. Metadata is bounded to 100 KB, signed payload text to 64 KB, archive download to its signed size (maximum 600 MiB) and declared unpacked size to 3 GiB. File hashing streams rather than loading the package into memory. Admission reserves declared compressed/unpacked space plus 64 MiB; actual filesystem failures still hold safely.

## Recovery and ownership

The app-owned `.updates` directory sits beside version folders, separate from native profiles and project stores. It contains the highest observed signed head, one current intent, digest-named download directories, an installation selection receipt and process leases. The manifest digest is the action identity across retries; no new prompt/task/credit identity is created.

The journal progresses through `offered → downloading → ready → approved → installing → installed`. Downloading or ready without durable approval cannot install. Partial downloads are not executable and a retry reuses the original offer. Admission and installation share one writer lock. A dead writer can be reconciled; a live/reused PID, unreadable lock or unknown recovery state holds rather than guessing ownership. Never clear a lock merely because it is old.

Windows process inspection supplements leases for older Node-based installations. If process visibility is unavailable, application of the update holds. This is not proof that every possible detached external tool has stopped; native recovery remains responsible for its uncertain effects. The updater does not edit project records or restore old control data.

Installation has two passes. Stage invokes the existing installer with preview shortcut destinations, validates the installed policy and performs the new native `--version` check. Commit reuses the same installation and points the real shortcuts at it, then commits the signed selection receipt. A crash between shortcut changes or receipt writes reconciles the same action; the old version remains on disk. If a version check fails before commit, the old selection remains in place. An approval valid when captured remains recoverable after offer expiry; this does not authorize a fresh expired offer or a downgrade. Selection of a previously installed signed version remains usable after its offer expires or a newer offer appears.

The bootstrap honors a committed selection without replaying a conversation. No live SQLite file is copied, no schema migration is performed, and no Stop, requirement change or credential state is rolled back. There is no automatic downgrade after a later UI/runtime fault. Retained binaries and existing native recovery provide an operator fallback subject to state compatibility.

## Verification

Tests cover signature validation, interrupted downloads, staged installation, shortcut changes and recovery. See [validation](VALIDATION.md) for results and the [release runbook](UPDATE-RELEASE-RUNBOOK.md) for signing and delivery.
