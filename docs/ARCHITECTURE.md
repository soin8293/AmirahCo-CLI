# Architecture and design decisions

The terminal connects three kinds of state. A session holds a conversation. A project records what the user approved. A workflow tracks the steps taken to implement it.

```mermaid
flowchart TD
  UI[Terminal] --> Chat[Chat or guided project]
  Chat --> Sessions[Native sessions and tasks]
  Chat --> Intake[Context and requirements]
  Intake --> Records[(Project records in SQLite)]
  Records --> Review[Review and approve revision]
  Review --> Build[Explicit Build]
  Build --> Flow[Foundry workflow]
  Flow --> Sessions
  Sessions --> Tools[Permission checks and tools]
  Tools --> Evidence[Artifacts and checks]
  Evidence --> Records
  Evidence --> Decision[Review and acceptance]
```

## Why separate project records from sessions?

A conversation can be reopened or extended without changing the approved scope. The [project record service](../src/services/projectRecords/README.md) uses SQLite transactions to keep related changes together. Session and run identifiers link back to their respective systems. A chat summary alone cannot authorize a build.

## What happens when work resumes?

The [recovery path](private-prototype-recovery.md) checks the saved activation, session and Stop state before dispatch. After an interruption, the first question is whether the previous action took effect. Reusing its identity lets the workflow distinguish an interrupted response from a new request.

## How do agents share work?

The lead coordinates work against a reviewed revision. Native tasks describe live activity. The workflow tracks steps and outstanding questions. Skills supply guidance, while the tool permission checks still apply. A worker's report is evidence for review. It cannot stand in for an independent decision.

## What happens if a provider fails?

The configured provider controls request capacity. Hosted tester credentials are restricted to the approved route. A temporary throttle, an exhausted allowance and a lost response require different handling. Only a request known to have been rejected before processing is safe to retry on that basis. See [tester access](native-tester-onboarding.md).

## How is completion checked?

Review depends on the current artifact and the checks performed on it. For example, editing a generated page after review can invalidate the review even if its path is unchanged. The workflow must reconcile outstanding questions and current checks before reporting completion.

[Current test coverage](VALIDATION.md) distinguishes local tests from live team and provider behavior. See [development](DEVELOPMENT.md) for source locations and verification commands.
