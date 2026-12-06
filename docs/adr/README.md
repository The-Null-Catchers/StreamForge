# Architecture decision records

An architecture decision record (ADR) captures one significant decision: the
context that forced it, what was decided and why, the alternatives that were
rejected, and the consequences the project accepts. Routine implementation
choices do not need an ADR.

## Process

- Number ADRs sequentially (`0001`, `0002`, …) and never reuse a number.
- Start a new ADR as **Proposed**. It becomes **Accepted** when the pull
  request that introduces it is merged.
- Do not rewrite an accepted ADR's decision. To change it, write a new ADR
  that supersedes it, and set the old one's status to
  `Superseded by NNNN`. Fixing typos and broken links is fine.
- Each ADR has: number and title, date, status, context, decision and
  rationale, alternatives considered, consequences and risks, and references.
- Add the ADR to the index below and any new terms to the
  [glossary](../GLOSSARY.md).

## Index

| ADR | Title | Status |
|-----|-------|--------|
| [0001](0001-browser-acceptance-inside-the-compose-network.md) | Run browser acceptance tests inside the Compose network | Proposed |
| [0002](0002-direct-upload-cors-and-csp-scoped-to-configured-origins.md) | Scope direct-upload CORS and CSP to the configured origins | Proposed |
| [0003](0003-browser-acceptance-in-the-required-stack-check.md) | Gate merges on browser acceptance in the required `stack` check | Proposed |
