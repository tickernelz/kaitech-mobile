#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';

const usage = 'usage: fling-gate.mjs --max-half-blank N [--out gate.json] [--baseline a.json ...] --pr b.json ...';

function fail(message) {
  console.error(message);
  process.exit(2);
}

const lists = { '--baseline': [], '--pr': [] };
let maxHalfBlank;
let out;
let list;
const args = process.argv.slice(2);
for (let index = 0; index < args.length; index += 1) {
  const arg = args[index];
  if (arg === '--max-half-blank') {
    maxHalfBlank = args[(index += 1)];
    list = undefined;
  } else if (arg === '--out') {
    out = args[(index += 1)];
    list = undefined;
  } else if (arg in lists) {
    list = lists[arg];
  } else if (list) {
    list.push(arg);
  } else {
    fail(`unexpected "${arg}"; ${usage}`);
  }
}
if (!/^\d+$/.test(maxHalfBlank ?? '')) fail(`bad --max-half-blank "${maxHalfBlank}"; ${usage}`);
const absolute = Number(maxHalfBlank);
const pr = lists['--pr'];
const baseline = lists['--baseline'];
if (!pr.length) fail(usage);
for (const files of [pr, baseline]) if (files.length > 0 && files.length % 2 === 0) fail(`an odd count of recordings per side is needed for a median; ${usage}`);

const halfBlank = (path) => {
  try {
    const value = JSON.parse(readFileSync(path, 'utf8')).halfBlank;
    return Number.isInteger(value) ? value : undefined;
  } catch {
    return undefined;
  }
};
const median = (values) => [...values].sort((a, b) => a - b)[(values.length - 1) / 2];
const readable = (values) => values.every((value) => value !== undefined);

const prCounts = pr.map(halfBlank);
const baselineCounts = baseline.map(halfBlank);
const baselineMedian = baseline.length && readable(baselineCounts) ? median(baselineCounts) : undefined;
const prMedian = readable(prCounts) ? median(prCounts) : undefined;
const limit = baselineMedian === undefined ? absolute : Math.max(absolute, baselineMedian);
const pass = prMedian !== undefined && prMedian <= limit;
const firstLimit = baselineCounts[0] === undefined ? absolute : Math.max(absolute, baselineCounts[0]);
const firstPass = prCounts[0] !== undefined && prCounts[0] <= firstLimit;

const shown = (values) => values.map((value) => value ?? 'unreadable').join(' ');
const result = { absolute, baseline: baselineCounts, baselineMedian, pr: prCounts, prMedian, limit, pass, firstSample: { limit: firstLimit, pass: firstPass } };
if (out) writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
if (baseline.length) console.log(`baseline half-blank = ${baselineMedian ?? 'unreadable'} (median of ${shown(baselineCounts)})`);
console.log(`half-blank = ${prMedian ?? 'unreadable'} (median of ${shown(prCounts)}), limit ${limit} (${baselineMedian === undefined ? 'absolute' : `baseline median, absolute ${absolute}`}): ${pass ? 'pass' : 'fail'}`);
console.log(`first recordings alone: ${prCounts[0] ?? 'unreadable'} against limit ${firstLimit}: ${firstPass ? 'pass' : 'fail'}`);
if (!pass) process.exit(1);
