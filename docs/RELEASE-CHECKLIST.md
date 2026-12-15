# Release checklist

Use a fresh checklist for each candidate. Record the source commit, release sequence, platform, test results and unresolved limitations in the release notes.

## Source and documentation

- [ ] Build from a clean checkout with the pinned runtimes and frozen lockfile.
- [ ] Run [workflow verification](DEVELOPMENT.md#run-relevant-checks), including the compiled skill catalogue and recovery tests.
- [ ] Review source and history for secrets, internal references and private state. Check component notices and release permissions.
- [ ] Check the README, setup instructions, support matrix and release notes against the exact candidate. Confirm download names and checksums.

## Windows package

- [ ] Allocate a unique sequence and follow the [packaging guide](../packaging/windows/README.md).
- [ ] Verify EXE and ZIP integrity, signing status, shortcut icons and bundled dependencies.
- [ ] Test a clean install in a path with spaces, reinstall, upgrade from the published build and interrupted recovery.
- [ ] On a separate Windows device, check visible startup, keyboard navigation, provider configuration, project creation, Stop and reopening unfinished work.
- [ ] Verify [archive compatibility](UPDATE-RELEASE-RUNBOOK.md#package-compatibility) with the previously shipped client before signing.
- [ ] Verify update approval, deferral, signature rejection and recovery after interruption using the [update guide](UPDATE-RELEASE-RUNBOOK.md).

## Access and delivery

- [ ] Verify manual approval, expiry, usage limits, contention, revocation and replacement with isolated accounts. Confirm capacity before inviting testers.
- [ ] Document which single-agent and team scenarios ran successfully. Mark remaining limitations explicitly.
- [ ] After release approval, verify anonymous downloads and signed feed delivery. Retain earlier immutable packages and record the published hashes.
