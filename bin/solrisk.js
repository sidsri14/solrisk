#!/usr/bin/env node
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, extname } from "node:path";
import { scanSource, formatText, ruleSummary } from "../src/index.js";

const SOURCE_EXT = new Set([".rs"]);

function usage() {
  console.log(`solrisk - static risk linter for Solana Anchor programs

usage:
  solrisk scan <file-or-dir> [--json] [--fail-on-high]
  solrisk rules
`);
}

function collect(target) {
  const stat = statSync(target);
  if (stat.isFile()) return [target];
  const out = [];
  for (const entry of readdirSync(target)) {
    const p = join(target, entry);
    const s = statSync(p);
    if (s.isDirectory()) {
      if (entry === "target" || entry === "node_modules" || entry === ".git") continue;
      out.push(...collect(p));
    } else if (SOURCE_EXT.has(extname(entry))) {
      out.push(p);
    }
  }
  return out;
}

const [, , command, ...rest] = process.argv;

if (command === "rules") {
  for (const r of ruleSummary()) console.log(`${r.id} ${r.severity.padEnd(6)} ${r.title}`);
  process.exit(0);
}

if (command !== "scan" || rest.length === 0) {
  usage();
  process.exit(2);
}

const json = rest.includes("--json");
const failOnHigh = rest.includes("--fail-on-high");
const target = rest.find((a) => !a.startsWith("--"));
if (!target) {
  usage();
  process.exit(2);
}

let files;
try {
  files = collect(target);
} catch (err) {
  console.error(`solrisk: cannot read ${target}: ${err.message}`);
  process.exit(2);
}

if (files.length === 0) {
  console.error(`solrisk: no .rs files found under ${target}`);
  process.exit(2);
}

const reports = files.map((f) => scanSource(readFileSync(f, "utf8"), { file: f }));
const total = reports.reduce(
  (acc, r) => ({
    high: acc.high + r.counts.high,
    medium: acc.medium + r.counts.medium,
    low: acc.low + r.counts.low,
  }),
  { high: 0, medium: 0, low: 0 },
);

if (json) {
  console.log(
    JSON.stringify(
      { schema: "solrisk/run/v1", files: reports.length, counts: total, reports },
      null,
      2,
    ),
  );
} else {
  for (const r of reports) {
    if (r.findings.length === 0) continue;
    console.log(formatText(r));
    console.log("");
  }
  console.log(
    `files=${reports.length} high=${total.high} medium=${total.medium} low=${total.low}`,
  );
}

process.exit(failOnHigh && total.high > 0 ? 1 : 0);
