// Rule definitions for solrisk.
//
// Each rule is a text-pattern check over Anchor/Rust source. This is a
// heuristic linter, not a compiler or a formal verifier: it reports patterns
// that are worth a human look, and its README states that limit plainly.

export const RULES = [
  {
    id: "S001",
    severity: "high",
    title: "Mutable account without a signer constraint",
    // #[account(mut)] with no "signer" and no "has_one" on the same attribute
    test(line) {
      if (!/#\[account\(/.test(line)) return false;
      if (!/\bmut\b/.test(line)) return false;
      if (/\bsigner\b/.test(line)) return false;
      if (/\bhas_one\b/.test(line)) return false;
      if (/\bseeds\s*=/.test(line)) return false;
      if (/\binit\b/.test(line)) return false;
      return true;
    },
    why: "A mutable account that is neither a signer nor seed-constrained can be passed in by an attacker when the instruction logic assumes ownership by the caller.",
    fix: "Add `signer` to the account constraint, or constrain it with `seeds`/`has_one` so only the intended account satisfies the check.",
  },
  {
    id: "S002",
    severity: "medium",
    title: "Unchecked arithmetic on an integer field",
    // x += y / x -= y where x looks like an amount/balance
    test(line) {
      if (!/[-+*]?=/.test(line)) return false;
      if (!/\b(amount|balance|total|supply|lamports|reserve|fee|shares?)\w*\s*[-+]=\s*/.test(line)) return false;
      if (/\bchecked_(add|sub|mul|div)\b/.test(line)) return false;
      if (/\bsaturating_\w+\b/.test(line)) return false;
      return true;
    },
    why: "Rust arithmetic on chain panics or wraps depending on build profile; either behaviour has cost real programs funds or uptime.",
    fix: "Use `checked_add`/`checked_sub` (or `saturating_*` where that is the intended semantic) and handle the None branch.",
  },
  {
    id: "S003",
    severity: "medium",
    title: "Deserialised account with no owner or type constraint",
    // #[account()] empty, or an account field with no owner/has_one/constraint
    test(line) {
      if (!/#\[account\(\s*\)\]/.test(line)) return false;
      return true;
    },
    why: "An account declared with an empty constraint list is not tied to this program's owner or to a discriminator the runtime checks here.",
    fix: "Declare the account type explicitly (e.g. `Account<'info, MyState>`) or add `owner = ...`/`has_one = ...`, so deserialisation cannot accept a foreign account.",
  },
  {
    id: "S004",
    severity: "high",
    title: "CPI target that is not a fixed program id",
    test(line) {
      if (!/\binvoke(_signed)?\s*\(/.test(line)) return false;
      if (/program_id\s*=\s*&?\s*[a-z_]+::id\(\)/.test(line)) return false;
      if (/\bID\b/.test(line)) return false;
      return true;
    },
    why: "Invoking a program id taken from instruction data or an unvalidated account lets a caller substitute an arbitrary program.",
    fix: "Pass a typed `Program<'info, SomeProgram>` or compare the id against a constant before invoking.",
  },
  {
    id: "S005",
    severity: "low",
    title: "Close constraint without an explicit destination",
    test(line) {
      if (!/\bclose\s*=/.test(line)) return false;
      if (/\bclose\s*=\s*[a-z_]+\b/.test(line)) return true;
      return false;
    },
    why: "`close = account` sends the rent to that account; if it is not the expected authority the rent can be redirected.",
    fix: "Close into a checked authority account, and assert that account is the expected owner.",
  },
];

export function ruleSummary() {
  return RULES.map((r) => ({ id: r.id, severity: r.severity, title: r.title }));
}
