import { RULES, ruleSummary } from "./rules.js";

const SEVERITY_WEIGHT = { high: 10, medium: 5, low: 2 };

/**
 * Scan one source string.
 * Returns findings with 1-based line numbers and a severity-weighted score.
 */
export function scanSource(source, { file = "<memory>" } = {}) {
  if (typeof source !== "string") throw new TypeError("source must be a string");
  const lines = source.split(/\r?\n/);
  const findings = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    for (const rule of RULES) {
      let hit = false;
      try {
        hit = rule.test(line);
      } catch {
        hit = false;
      }
      if (hit) {
        findings.push({
          rule: rule.id,
          severity: rule.severity,
          title: rule.title,
          file,
          line: i + 1,
          excerpt: line.trim().slice(0, 200),
          why: rule.why,
          fix: rule.fix,
        });
      }
    }
  }

  return {
    schema: "solrisk/report/v1",
    file,
    lines: lines.length,
    findings,
    counts: countBySeverity(findings),
    score: scoreOf(findings),
    pass: findings.every((f) => f.severity !== "high"),
  };
}

export function countBySeverity(findings) {
  const counts = { high: 0, medium: 0, low: 0 };
  for (const f of findings) counts[f.severity] += 1;
  return counts;
}

export function scoreOf(findings) {
  const penalty = findings.reduce((sum, f) => sum + (SEVERITY_WEIGHT[f.severity] ?? 0), 0);
  return Math.max(0, 100 - penalty);
}

export function formatText(report) {
  const out = [];
  out.push(`solrisk ${report.schema} file=${report.file} lines=${report.lines}`);
  out.push(
    `score=${report.score} high=${report.counts.high} medium=${report.counts.medium} low=${report.counts.low} pass=${report.pass}`,
  );
  for (const f of report.findings) {
    out.push(`${f.file}:${f.line} ${f.severity.toUpperCase()} ${f.rule} ${f.title}`);
    out.push(`  > ${f.excerpt}`);
    out.push(`  fix: ${f.fix}`);
  }
  if (report.findings.length === 0) out.push("no findings");
  return out.join("\n");
}

export { RULES, ruleSummary };
