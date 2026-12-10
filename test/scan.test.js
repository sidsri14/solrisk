import test from "node:test";
import assert from "node:assert/strict";
import { scanSource, countBySeverity, scoreOf, formatText, ruleSummary } from "../src/index.js";

test("clean instruction produces no findings and passes", () => {
  const src = `
pub fn transfer(ctx: Context<Transfer>, amount: u64) -> Result<()> {
    let from = &ctx.accounts.from;
    require!(from.owner == ctx.program_id, ErrorCode::BadOwner);
    Ok(())
}
`;
  const report = scanSource(src);
  assert.equal(report.findings.length, 0);
  assert.equal(report.pass, true);
  assert.equal(report.score, 100);
});

test("S001 flags mutable account without signer", () => {
  const report = scanSource("#[account(mut)]\npub vault: Account<'info, Vault>,");
  const hit = report.findings.find((f) => f.rule === "S001");
  assert.ok(hit, "expected S001");
  assert.equal(hit.severity, "high");
  assert.equal(report.pass, false);
});

test("S001 allows signer, seeds and init variants", () => {
  for (const line of [
    "#[account(mut, signer)]",
    "#[account(mut, seeds = [b\"vault\"], bump)]",
    "#[account(mut, init, payer = user, space = 8 + 32)]",
    "#[account(mut, has_one = authority)]",
  ]) {
    const report = scanSource(line);
    assert.equal(
      report.findings.filter((f) => f.rule === "S001").length,
      0,
      `should not flag: ${line}`,
    );
  }
});

test("S002 flags unchecked amount arithmetic and allows checked variants", () => {
  const bad = scanSource("vault.balance += amount;");
  assert.equal(bad.findings.filter((f) => f.rule === "S002").length, 1);

  const good = scanSource("vault.balance = vault.balance.checked_add(amount).ok_or(ErrorCode::Overflow)?;");
  assert.equal(good.findings.filter((f) => f.rule === "S002").length, 0);

  const sat = scanSource("total_fee = total_fee.saturating_sub(fee);");
  assert.equal(sat.findings.filter((f) => f.rule === "S002").length, 0);
});

test("S003 flags empty account attribute", () => {
  const report = scanSource("#[account()]\npub state: UncheckedAccount<'info>,");
  assert.equal(report.findings.filter((f) => f.rule === "S003").length, 1);
});

test("S004 flags CPI without fixed program id", () => {
  const bad = scanSource("invoke(&ix, accounts)?;");
  assert.equal(bad.findings.filter((f) => f.rule === "S004").length, 1);

  const good = scanSource("invoke(&ix, accounts)?; // program_id = &token::ID");
  assert.equal(good.findings.filter((f) => f.rule === "S004").length, 0);
});

test("S005 flags close without destination assertion", () => {
  const report = scanSource("#[account(mut, close = destination)]");
  assert.equal(report.findings.filter((f) => f.rule === "S005").length, 1);
});

test("line numbers are 1-based and excerpts are trimmed", () => {
  const report = scanSource("\n\n    #[account(mut)]   \npub vault: Account<'info, Vault>,");
  const hit = report.findings.find((f) => f.rule === "S001");
  assert.equal(hit.line, 3);
  assert.equal(hit.excerpt, "#[account(mut)]");
});

test("score drops by severity weight and never goes below zero", () => {
  assert.equal(scoreOf([]), 100);
  assert.equal(scoreOf([{ severity: "high" }]), 90);
  assert.equal(scoreOf([{ severity: "medium" }, { severity: "low" }]), 93);
  assert.equal(scoreOf(Array(20).fill({ severity: "high" })), 0);
});

test("counts split by severity", () => {
  const counts = countBySeverity([
    { severity: "high" },
    { severity: "high" },
    { severity: "low" },
  ]);
  assert.deepEqual(counts, { high: 2, medium: 0, low: 1 });
});

test("formatText reports a summary line and each finding", () => {
  const report = scanSource("#[account(mut)]\npub vault: Account<'info, Vault>,");
  const text = formatText(report);
  assert.match(text, /score=\d+ high=1/);
  assert.match(text, /S001/);
  assert.match(text, /fix:/);
});

test("ruleSummary lists five rules with ids and severities", () => {
  const rules = ruleSummary();
  assert.equal(rules.length, 5);
  assert.deepEqual(
    rules.map((r) => r.id),
    ["S001", "S002", "S003", "S004", "S005"],
  );
  for (const r of rules) assert.ok(["high", "medium", "low"].includes(r.severity));
});

test("non-string input throws", () => {
  assert.throws(() => scanSource(null), TypeError);
});
