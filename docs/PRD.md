# Product requirements

AmirahCo CLI helps developers carry a project from an initial brief through implementation and review while retaining control over permissions, scope and delivery.

## Project experience

- On Windows x64, install for the current user, launch from either shortcut and connect a supported provider. Keep optional tester registration and manual approval separate.
- Preserve the startup artwork and information table, arrow-key navigation, transcript scrolling, command history and agent tabs.
- Offer direct chat, a guided project and access to saved work. Reopen interrupted intake with saved answers intact.
- Keep Elric centered as the terminal width changes. Preserve reduced motion, the globe and the scrolling controls.
- Distinguish errors, warnings, guidance and success across the terminal themes. Keep status text and the selected action readable without color. Clear outdated feedback when a retry succeeds.
- On reopen, distinguish unanswered questions, incomplete AI requests and local save failures. Keep the last saved draft and change request. Retain only a safe failure category when available and say when the cause is unknown. Offer an explicit next action without replaying a request or granting approval.
- Use follow-up questions to resolve gaps. Once the user confirms the context, save it and draft the PRD without a second prompt. Allow revisions before approval.
- Require explicit **Build** after approval. Start eligible work immediately, without another chat message. A general request to continue cannot approve a new revision.

## Execution and recovery

1. Bind the approved revision to the workspace, original session and workflow run. Use current context, permissions, limits and Stop state for each handoff.
2. Count the lead in the selected team size. A single agent may check its own work, but cannot provide independent review or user acceptance.
3. Let agents make reversible decisions within the approved scope. Record assumptions and observed failures. Pause on Stop, missing credentials, exhausted limits, uncertain effects or decisions outside the approved scope.
4. Keep the original activation when leaving during a save. Reopening a running, waiting, completed or review-stage project must not dispatch duplicate work.
5. Reconcile interrupted submissions using their original identity. A new check gets a distinct identity even when its output matches. Preserve newer evidence during retries.
6. Require current file contents, passing checks, matching approval and review, consistent workflow status and answers to outstanding questions across all board pages. Changes invalidate affected evidence.

## Distribution and privacy

- Publish versioned EXE and ZIP downloads with checksums. Keep local builds distinct from published assets. Preserve the desktop icon and use the white-on-emerald mark in supported Windows Terminal launches.
- Show the official logo, animated Elric, active installation stage and percentage in the Windows setup wizard. Keep license review, location, shortcut and launch choices accessible by keyboard. Display a static mascot when system animation is disabled.
- Keep the outer ZIP compatible with installed r14 clients. Include the complete license notices in `README.txt`. Verify that staging leaves active shortcuts untouched and that installation switches both to the new version.
- Verify update signatures and package integrity. Preserve saved sessions, stopped work and in-progress edits through interruptions and upgrades.
- Exclude credentials and private runtime data. Enforce tester limits, expiry and revocation server-side. Replacements retain usage. Share only aggregate evaluation results without conversation content.
- Document outstanding tests before expanding support claims. Validate team recovery, channel rollover and sustained load separately.

[Architecture](ARCHITECTURE.md) · [Capabilities](CAPABILITIES.md) · [Release checklist](RELEASE-CHECKLIST.md) · [Validation](VALIDATION.md)
