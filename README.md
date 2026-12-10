# solrisk

Static risk linter for Solana Anchor programs. It reads `.rs` sources and reports
patterns worth a human look: mutable accounts with no signer or seed constraint,
unchecked arithmetic on balances, bare `#[account()]` declarations, CPI calls with
no fixed program id, and `close =` without an asserted destination.

This is a **heuristic text linter**, not a compiler and not a formal verifier. It
cannot see macro expansion, types, or runtime state, so it produces candidates for
review and never a proof of safety. A clean run means "no rule pattern matched",
not "this program is safe".

## Install / run

No install needed with Node 20+:

```sh
node bin/solrisk.js scan <file-or-dir>
node bin/solrisk.js scan <file-or-dir> --json
node bin/solrisk.js scan <file-or-dir> --fail-on-high
node bin/solrisk.js rules
```

`--fail-on-high` exits 1 when any `high` finding exists, so it can gate CI.

## Rules

| id | severity | what it looks for |
|---|---|---|
| S001 | high | `#[account(mut)]` with no `signer`, `seeds`, `init` or `has_one` |
| S002 | medium | `+=` / `-=` on a balance-like field with no `checked_*` / `saturating_*` |
| S003 | medium | an empty `#[account()]` constraint |
| S004 | high | `invoke(..)` / `invoke_signed(..)` with no fixed program id |
| S005 | low | `close = account` with no destination assertion |

Scoring: 100 minus 10 per high, 5 per medium, 2 per low, floored at 0.

## Example

`examples/vault_demo.rs` deliberately contains a vulnerable `deposit` and a safe
`withdraw`:

```sh
$ node bin/solrisk.js scan examples
solrisk solrisk/report/v1 file=examples/vault_demo.rs lines=41
score=73 high=2 medium=1 low=1 pass=false
examples/vault_demo.rs:9 MEDIUM S002 Unchecked arithmetic on an integer field
  > vault.balance += amount;
examples/vault_demo.rs:22 HIGH S001 Mutable account without a signer constraint
  > #[account(mut)]
```

## Tests

```sh
npm test
```

13 tests cover each rule's positive and negative cases, line numbers, scoring,
counts, text output and the rule registry.

## Limits

- Single-line pattern matching; multi-line account attributes are not joined.
- No macro expansion, so `#[derive(Accounts)]` field types are not resolved.
- Rust arithmetic panics in debug and wraps in release: S002 flags the pattern
  either way, and the fix text says which construct to prefer.
- Not affiliated with Anchor, Solana Labs or the Solana Foundation.

## License

MIT
