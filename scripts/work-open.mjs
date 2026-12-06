#!/usr/bin/env node
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseGfxinfo } from './phone.mjs';

function install(path) {
  adb('install', '-r', '-d', path);
  shell(`am start -W -n ${pkg}/.MainActivity >/dev/null`);
  sleep(3000);
}

const usage = 'usage: work-open.mjs --module discovery|mom|approvals|files|calendar|tables [--apk name=path ...] [--rounds 3] [--hold-ms 4000] [--serial S] [--out result.json] [--videos dir]';
const pkg = 'io.kaitech.mobile';
const scale = 4;
const changedLevel = 24;
const tapShare = 0.04;
const switchShare = 0.02;
const settledShare = 0.004;
const targets = {
  discovery: { tile: 'work-discovery', screen: 'tab-discovery', back: 'header-back' },
  mom: { tile: 'work-mom', screen: 'mom-menu', back: 'header-back' },
  approvals: { tile: 'work-approvals', screen: 'approvals-box', back: 'header-back' },
  files: { tile: 'work-files', screen: 'files-trail', back: 'header-back' },
  calendar: { tile: 'work-calendar', screen: 'calendar-day', back: 'header-back' },
  tables: { tile: 'work-tables', screen: 'tables-list', back: 'header-back' },
};

function fail(message) {
  console.error(message);
  process.exit(2);
}

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
};
const number = (name, fallback) => {
  const value = Number(option(name, fallback));
  if (!Number.isFinite(value) || value <= 0) fail(`bad ${name}; ${usage}`);
  return value;
};
const module = option('--module');
if (!module || !targets[module]) fail(usage);
const rounds = number('--rounds', 3);
const holdMs = number('--hold-ms', 4000);
const serial = option('--serial', process.env.ANDROID_SERIAL);
const out = option('--out');
const videos = option('--videos');
const apks = args.flatMap((value, index) => (args[index - 1] === '--apk' ? [value] : [])).map((pair) => {
  const at = pair.indexOf('=');
  if (at < 1) fail(`bad --apk "${pair}"; ${usage}`);
  return { name: pair.slice(0, at), path: pair.slice(at + 1) };
});
if (!apks.length) fail(usage);

const adbArgs = serial ? ['-s', serial] : [];
const adb = (...rest) => execFileSync('adb', [...adbArgs, ...rest], { encoding: 'utf8', maxBuffer: 64 << 20 });
const shell = (command) => adb('shell', command);
const sleep = (ms) => execFileSync('sleep', [String(ms / 1000)]);

function foreground() {
  const line = shell('dumpsys activity activities').split('\n').find((entry) => entry.includes('topResumedActivity'));
  return line?.includes(pkg) ?? false;
}

function nodes() {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    shell('rm -f /sdcard/work-open.xml; uiautomator dump /sdcard/work-open.xml >/dev/null 2>&1; true');
    const xml = shell('cat /sdcard/work-open.xml 2>/dev/null; true');
    if (xml.includes(pkg)) {
      const found = new Map();
      for (const [, id, left, top, right, bottom] of xml.matchAll(/resource-id="([^"]+)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g)) {
        if (!found.has(id)) found.set(id, { x: Math.round((+left + +right) / 2), y: Math.round((+top + +bottom) / 2), top: +top });
      }
      return found;
    }
    sleep(1000);
  }
  fail('uiautomator dump never showed the app');
}

function waitFor(id) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const found = nodes();
    if (found.has(id)) return found;
    sleep(500);
  }
  fail(`${id} never appeared`);
}

function frames(video) {
  const width = Math.round(720 / scale);
  const probe = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', video], { encoding: 'utf8' }).trim().split(',').map(Number);
  const height = Math.round((probe[1] / probe[0]) * width);
  const pts = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'frame=pts_time', '-of', 'csv=p=0', video], { encoding: 'utf8' })
    .trim()
    .split('\n')
    .map((line) => Math.round(Number(line.split(',')[0]) * 1000));
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', video, '-fps_mode', 'passthrough', '-vf', `scale=${width}:${height},format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'ignore'] });
  const size = width * height;
  const count = Math.min(pts.length, Math.floor(raw.length / size));
  return { width, height, list: Array.from({ length: count }, (_, index) => ({ at: pts[index], pixels: raw.subarray(index * size, (index + 1) * size) })) };
}

function share(video, a, b, box) {
  let changed = 0;
  let total = 0;
  for (let y = box.top; y < box.bottom; y += 1) {
    for (let x = box.left; x < box.right; x += 1) {
      const at = y * video.width + x;
      total += 1;
      if (Math.abs(a[at] - b[at]) > changedLevel) changed += 1;
    }
  }
  return changed / total;
}

function timeline(path, tap) {
  const video = frames(path);
  const { list } = video;
  if (list.length < 2) return null;
  const near = { left: Math.max(0, Math.round(tap.x / scale) - 8), right: Math.min(video.width, Math.round(tap.x / scale) + 8), top: Math.max(0, Math.round(tap.y / scale) - 8), bottom: Math.min(video.height, Math.round(tap.y / scale) + 8) };
  const content = { left: 0, right: video.width, top: 0, bottom: video.height };
  const before = list[0].pixels;
  const tapIndex = list.findIndex((frame, index) => index > 0 && share(video, frame.pixels, before, near) > tapShare);
  if (tapIndex < 0) return null;
  const firstIndex = list.findIndex((frame, index) => index >= tapIndex && share(video, frame.pixels, before, content) > switchShare);
  if (firstIndex < 0) return { tapToFirst: null, tapToReady: null };
  const last = list.at(-1).pixels;
  let readyIndex = list.length - 1;
  while (readyIndex > firstIndex && share(video, list[readyIndex - 1].pixels, last, content) < settledShare) readyIndex -= 1;
  const tapAt = list[tapIndex].at;
  return { tapToFirst: list[firstIndex].at - tapAt, tapToReady: list[readyIndex].at - tapAt };
}

function openHub() {
  shell(`am force-stop ${pkg}`);
  sleep(800);
  shell(`am start -W -n ${pkg}/.MainActivity`);
  waitFor('tab-button-work');
  sleep(1500);
  const hub = nodes().get('tab-button-work');
  shell(`input tap ${hub.x} ${hub.y}`);
  waitFor('work-hub');
  sleep(1000);
}

function measure(build, round) {
  openHub();
  const target = targets[module];
  if (!foreground()) fail(`${pkg} is not in front; stop before touching the phone`);
  const tile = nodes().get(target.tile);
  if (!tile) fail(`${target.tile} is not on the Kerja hub`);
  shell(`dumpsys gfxinfo ${pkg} reset >/dev/null`);
  const device = '/sdcard/work-open.mp4';
  shell(`rm -f ${device}`);
  const recorder = spawn('adb', [...adbArgs, 'shell', 'screenrecord', '--bit-rate', '12000000', device], { stdio: 'ignore' });
  sleep(900);
  const before = Date.now();
  shell(`input tap ${tile.x} ${tile.y}`);
  waitFor(target.screen);
  const visibleAt = Date.now() - before;
  sleep(holdMs);
  shell('pkill -INT screenrecord; true');
  for (let attempt = 0; attempt < 20 && recorder.exitCode === null; attempt += 1) sleep(250);
  sleep(600);
  const stats = parseGfxinfo(shell(`dumpsys gfxinfo ${pkg}`));
  const work = videos ?? mkdtempSync(join(tmpdir(), 'work-open-'));
  const local = join(work, `${build}-${module}-${round}.mp4`);
  adb('pull', device, local);
  const times = timeline(local, tile);
  shell(`rm -f ${device}`);
  if (!videos) rmSync(work, { recursive: true, force: true });
  const back = nodes().get(target.back);
  if (back) shell(`input tap ${back.x} ${back.y}`);
  else shell('input keyevent KEYCODE_BACK');
  waitFor('work-hub');
  sleep(500);
  return { visibleAt, ...times, janky: stats?.janky ?? null, frames: stats?.frames ?? 0, p90: stats?.p90 ?? null, p99: stats?.p99 ?? null };
}

const runs = [];
for (let round = 1; round <= rounds; round += 1) {
  const order = round % 2 ? apks : [...apks].reverse();
  for (const build of order) {
    install(build.path);
    const measured = measure(build.name, round);
    runs.push({ build: build.name, round, module, ...measured });
    console.log(JSON.stringify(runs.at(-1)));
  }
}
const mean = (values) => {
  const clean = values.filter((value) => typeof value === 'number' && Number.isFinite(value));
  return clean.length ? Math.round(clean.reduce((sum, value) => sum + value, 0) / clean.length) : null;
};
for (const name of new Set(runs.map((run) => run.build))) {
  const mine = runs.filter((run) => run.build === name);
  console.log(`${name} ${module}: visible ${mean(mine.map((run) => run.visibleAt))} ms, ready ${mean(mine.map((run) => run.tapToReady))} ms over the frames, janky ${mean(mine.map((run) => run.janky))}% (${mine.length} runs)`);
}
if (out) (await import('node:fs')).writeFileSync(out, JSON.stringify(runs, null, 2) + '\n');
