# 0003. Gate merges on browser acceptance in the required `stack` check

- **Date:** 2026-12-04
- **Status:** Proposed

## Context

The repository ruleset requires two strict status checks, `quality` and
`stack`. A new workflow or job that runs the browser suite would not be
required unless the ruleset changed, so a pull request could merge with
`stack` green while the browser suite had never run or had failed.

## Decision

Run the Playwright suite as a step of the existing `stack` job in
`.github/workflows/ci.yml`, after the API integration suite and before
teardown, against the same Compose stack:

1. Start the stack and wait for API health.
2. Run the integration suite.
3. Run `docker compose run --name streamforge-e2e e2e`.
4. Check that migrations are repeatable.
5. Always: copy `e2e-results/` (HTML report, JSON results, failure
   screenshots, redacted browser logs, axe results) out of the runner
   container, scan it with `tests/e2e/scan-artifacts.py`, and upload it as
   a workflow artifact only if the scan passes; print service logs.
6. Always: `docker compose down -v`.

A failure at any step fails `stack`. The job's timeout stays bounded.

## Alternatives considered

- **A separate `e2e` job or workflow.** Easier to read, but not required by
  the ruleset, so it could fail silently. Rejected.
- **Add a third required check.** Needs a ruleset change by the owners and
  would duplicate the stack start-up. Rejected for now; it can be revisited
  if the `stack` job grows too slow.

## Consequences and risks

- `stack` takes longer because it pulls the Playwright image and runs the
  journey (upload, transcode, playback). The measured duration is in the
  pull request's CI run.
- A flaky browser test now blocks merges. The suite avoids fixed sleeps,
  uses bounded polling, and keeps failure screenshots, redacted browser
  logs and axe results so a failure can be diagnosed rather than retried
  blindly. `retries` is 0.
- The artifact is public on this repository, so CI does not record
  Playwright traces: a trace captures every request, including bearer and
  playback tokens and presigned storage URLs. Traces stay on for local runs
  (`CI` unset). The scan step fails the job, instead of uploading, if it
  finds a trace, HAR, video, archive or token pattern in the results.

## References

- `.github/workflows/ci.yml`
- [ADR 0001](0001-browser-acceptance-inside-the-compose-network.md)
