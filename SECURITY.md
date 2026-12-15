# Security policy

## Report a vulnerability

Use GitHub private vulnerability reporting when available. Otherwise contact the [maintainer](https://github.com/soin8293) to arrange a private reporting channel. Keep sensitive details out of public issues.

Include the affected version, operating system, impact and minimal reproduction steps using synthetic data. Remove credentials, private conversations and project files from logs or screenshots. Revoke exposed credentials through the issuing service.

## Supported builds

The current [Windows x64 pilot](docs/quick-start-windows.md) is the reference build for reproducing reports. For source builds include the commit ID. Older pilot builds have no guaranteed maintenance period.

## Credentials and permissions

Use the provider setup screen. Keep private configuration outside the repository. Hosted tester accounts require manual approval and have bounded, revocable access. See [data and privacy](docs/DATA-AND-PRIVACY.md).

Review tool permissions before working with sensitive projects. A model response or skill cannot grant permission or independently approve its own work.

## Repository protections

Review secret-scanning alerts and scan source history before releases. Never bypass a push block for a real credential. Report any suspected exposure privately.

## Installer verification

Compare the download with the published SHA-256 checksums. The Windows installer is unsigned. The [update mechanism](docs/windows-updates.md) separately verifies signed update metadata and package integrity.
