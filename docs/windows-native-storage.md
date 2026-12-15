# Native Windows project storage

The IntakeStore API saves and reopens intake, personalized answers, PRD revisions and Stop state using a single writer. Schema v1 contains twelve tables and twenty record kinds. See [Windows Build](windows-native-build.md) for workspace and interpreter requirements.

## Location and host boundary

The default root is `%LOCALAPPDATA%\AmirahCo CLI\state\projects`.
An explicit Windows drive-absolute `XDG_STATE_HOME` selects
`<override>\amirahco-cli\projects`. Storage requires a local fixed NTFS volume;
UNC/network paths, reparse/junction ancestors, alternate streams, trailing aliases
and multiply-linked database files are refused. Paths containing spaces are tested.
Existing Linux stores are not copied or automatically migrated.

New private directories receive a protected owner/SYSTEM/Administrators ACL.
Existing broad or inherited root ACLs are refused without rewriting permissions
or user files. Held native directory/database handles prevent replacement while
the writer is active. Closing the writer releases them. A missing database on
reopen remains unavailable; it is never silently initialized.

Koffi **3.3.6**, pinned in the dependency and bundling contracts, calls the Windows
APIs. The helper is loaded only by the Windows writer. Install the matching runtime
dependency and architecture binary using the package manager; copying the JavaScript
bundle alone is insufficient. The tested host is Windows x64 with Node 24.22.1.
Other Windows architectures and minimum Node versions are not qualified here.

## Save and recovery

SQLite still uses DELETE journaling and synchronous EXTRA. The native helper pins
the database identity before its canonical path is opened. Publication retains
immutable snapshots, hashes, atomic hardlink/rename and authoritative readback.
Directory durability uses an actual write-capable backup-semantics directory handle
and `FlushFileBuffers`; failed flushes return errors instead of being ignored.

Windows runs the sole writer in a dedicated Node child process, so forced writer
exit also releases native handles. This is an internal helper, not another agent
session. Startup acknowledgment precedes queued requests; shutdown awaits process
close and drained IPC. Idle writer pipes are unreferenced so they cannot keep the
app open. Diagnostic causes remain bounded; an uncertain reply still returns the
existing UNKNOWN outcome and requires reconciliation of the original operation.

Stop priority, live fencing during a failed save, explicit scoped Resume and the
rule that a newer Stop defeats prepared Resume are unchanged. Process interruption
before commit retains the prior complete revision. Interruption after commit
reconciles the original operation and republishes only its exact saved projection.
This projection recovery is not automatic code-quality repair.

## Verification

Run `bun run test:intake-storage` from a source checkout. The runner compiles the project record service and exercises it in disposable projects with native Node.js.

The first Windows storage suite passed 37 tests, including interrupted transactions, lost replies, stale writers, bounded simulated storage exhaustion, Stop and Resume, PRD recovery and file-identity checks. The later [Build suite](windows-native-build.md) added the two previously Linux-only result cases.

Preserve application data during upgrades. Never bypass identity checks or reset a database to force a project to reopen.
