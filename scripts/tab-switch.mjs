#!/usr/bin/env node
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { install, parseGfxinfo } from './phone.mjs';

const usage = 'usage: tab-switch.mjs [--rounds 3] [--tabs discovery,mom,activity,chat] [--apk name=path ...] [--hold-ms 3000] [--settle-ms 2500] [--frames-only] [--serial S] [--out result.json] [--videos dir]';
const pkg = 'io.kaitech.mobile';
const scale = 4;
const changedLevel = 24;
const tapShare = 0.04;
const switchShare = 0.02;
const settledShare = 0.004;
const statusBarPx = 64;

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
const rounds = number('--rounds', 3);
const holdMs = number('--hold-ms', 3000);
const settleMs = number('--settle-ms', 2500);
const tabs = option('--tabs', 'discovery,mom,activity,chat').split(',');
const serial = option('--serial', process.env.ANDROID_SERIAL);
const out = option('--out');
const videos = option('--videos');
const framesOnly = args.includes('--frames-only');
const apks = args
  .flatMap((value, index) => (args[index - 1] === '--apk' ? [value] : []))
  .map((pair) => {
    const at = pair.indexOf('=');
    if (at < 1) fail(`bad --apk "${pair}"; ${usage}`);
    return { name: pair.slice(0, at), path: pair.slice(at + 1) };
  });
if (videos) mkdirSync(videos, { recursive: true });

const adbArgs = serial ? ['-s', serial] : [];
const adb = (...rest) => execFileSync('adb', [...adbArgs, ...rest], { encoding: 'utf8', maxBuffer: 64 << 20 });
const shell = (command) => adb('shell', command);
const sleep = (ms) => execFileSync('sleep', [String(ms / 1000)]);

function foreground() {
  const line = shell('dumpsys activity activities').split('\n').find((entry) => entry.includes('topResumedActivity'));
  return line?.includes(pkg) ?? false;
}

function nodes() {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    shell('rm -f /sdcard/tab-switch.xml; uiautomator dump /sdcard/tab-switch.xml >/dev/null 2>&1; true');
    const xml = shell('cat /sdcard/tab-switch.xml 2>/dev/null; true');
    if (xml.includes(pkg)) {
      const found = new Map();
      for (const [, id, selected, left, top, right, bottom] of xml.matchAll(/resource-id="([^"]+)"[^>]*selected="(true|false)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g)) {
        if (!found.has(id)) found.set(id, { x: Math.round((+left + +right) / 2), y: Math.round((+top + +bottom) / 2), top: +top, selected: selected === 'true' });
      }
      return found;
    }
    sleep(1000);
  }
  fail('uiautomator dump never showed the app');
}

function waitFor(id) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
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

function timeline(path, tap, barTop) {
  const video = frames(path);
  const { list } = video;
  if (list.length < 2) return null;
  const near = { left: Math.max(0, Math.round(tap.x / scale) - 8), right: Math.min(video.width, Math.round(tap.x / scale) + 8), top: Math.max(0, Math.round(tap.y / scale) - 8), bottom: Math.min(video.height, Math.round(tap.y / scale) + 8) };
  const content = { left: 0, right: video.width, top: Math.round(statusBarPx / scale), bottom: Math.round(barTop / scale) - 2 };
  const before = list[0].pixels;
  const tapIndex = list.findIndex((frame, index) => index > 0 && share(video, frame.pixels, before, near) > tapShare);
  if (tapIndex < 0) return null;
  const firstIndex = list.findIndex((frame, index) => index >= tapIndex && share(video, frame.pixels, before, content) > switchShare);
  if (firstIndex < 0) return { tapToFirst: null, tapToReady: null, framesAfterTap: list.length - tapIndex };
  const last = list.at(-1).pixels;
  let readyIndex = list.length - 1;
  while (readyIndex > firstIndex && share(video, list[readyIndex - 1].pixels, last, content) < settledShare) readyIndex -= 1;
  const tapAt = list[tapIndex].at;
  return { tapToFirst: list[firstIndex].at - tapAt, tapToReady: list[readyIndex].at - tapAt, framesAfterTap: list.length - tapIndex };
}

function button(tab) {
  const box = nodes().get(`tab-button-${tab}`);
  if (!box) fail(`tab-button-${tab} is not on screen`);
  return box;
}

function selectedTab() {
  const found = nodes();
  return tabs.find((tab) => found.get(`tab-button-${tab}`)?.selected) ?? null;
}

function framesOf(tab, tap) {
  shell(`dumpsys gfxinfo ${pkg} reset >/dev/null`);
  shell(`input tap ${tap.x} ${tap.y}`);
  sleep(holdMs);
  const stats = parseGfxinfo(shell(`dumpsys gfxinfo ${pkg}`));
  const landed = selectedTab();
  if (landed !== tab) fail(`tapped ${tab} but ${landed} is selected; the numbers measured another screen`);
  return { janky: stats?.janky ?? null, frames: stats?.frames ?? 0, p90: stats?.p90 ?? null, p99: stats?.p99 ?? null };
}

function record(name, tab, barTop) {
  const tap = button(tab);
  if (tap.selected) fail(`${tab} is already selected before its switch`);
  if (framesOnly) return framesOf(tab, tap);
  shell(`dumpsys gfxinfo ${pkg} reset >/dev/null`);
  const device = '/sdcard/tab-switch.mp4';
  shell(`rm -f ${device}`);
  const recorder = spawn('adb', [...adbArgs, 'shell', 'screenrecord', '--bit-rate', '12000000', device], { stdio: 'ignore' });
  sleep(900);
  shell(`input tap ${tap.x} ${tap.y}`);
  sleep(holdMs);
  shell('pkill -INT screenrecord; true');
  for (let attempt = 0; attempt < 20 && recorder.exitCode === null; attempt += 1) sleep(250);
  sleep(600);
  const stats = parseGfxinfo(shell(`dumpsys gfxinfo ${pkg}`));
  const local = join(videos ?? process.env.TMPDIR ?? '/tmp', `${name}.mp4`);
  adb('pull', device, local);
  const times = timeline(local, tap, barTop);
  if (!videos) rmSync(local, { force: true });
  const landed = selectedTab();
  if (landed !== tab) fail(`tapped ${tab} but ${landed} is selected; the numbers measured another screen`);
  return { ...times, janky: stats?.janky ?? null, frames: stats?.frames ?? 0, p90: stats?.p90 ?? null, p99: stats?.p99 ?? null };
}

function launch() {
  shell(`am force-stop ${pkg}`);
  sleep(800);
  const said = shell(`am start -W -n ${pkg}/.MainActivity`);
  const total = Number(said.match(/TotalTime: (\d+)/)?.[1] ?? NaN);
  const found = waitFor('tab-button-chat');
  sleep(settleMs);
  const pss = Number(shell(`dumpsys meminfo ${pkg}`).match(/TOTAL PSS:\s+(\d+)/)?.[1] ?? NaN);
  return { launchTotal: total, pss: Math.round(pss / 1024), found };
}

function measureRound(build, round) {
  const { launchTotal, pss, found } = launch();
  if (!foreground()) fail(`${pkg} is not in front; stop before touching the phone`);
  const barTop = found.get('navigation-bar')?.top ?? found.get('tab-bar')?.top;
  if (!barTop) fail('navigation bar not found');
  runs.push({ build, round, tab: 'chat', pass: 'launch', tapToFirst: launchTotal, pssMb: pss });
  console.log(JSON.stringify(runs.at(-1)));
  for (const pass of ['cold', 'warm']) {
    for (const tab of tabs) {
      if (pass === 'cold' && tab === 'chat') {
        const chat = button('chat');
        shell(`input tap ${chat.x} ${chat.y}`);
        sleep(holdMs);
        if (selectedTab() !== 'chat') fail('chat did not open after the cold pass');
        continue;
      }
      if (!foreground()) fail(`${pkg} left the front during ${tab}`);
      runs.push({ build, round, tab, pass, ...record(`${build}-r${round}-${pass}-${tab}`, tab, barTop) });
      console.log(JSON.stringify(runs.at(-1)));
    }
  }
}

const builds = apks.length ? apks : [{ name: 'installed', path: null }];
const runs = [];
for (let round = 1; round <= rounds; round += 1) {
  const order = round % 2 === 1 ? builds : [...builds].reverse();
  for (const build of order) {
    if (build.path) install(build, serial);
    measureRound(build.name, round);
  }
}

const median = (values) => {
  const sorted = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
};
const summary = [];
for (const { name: build } of builds) {
  for (const pass of ['launch', 'cold', 'warm']) {
    for (const tab of ['chat', ...tabs.filter((name) => name !== 'chat')]) {
      const mine = runs.filter((run) => run.build === build && run.tab === tab && run.pass === pass);
      if (!mine.length) continue;
      summary.push({ build, tab, pass, runs: mine.length, tapToFirst: median(mine.map((run) => run.tapToFirst)), tapToReady: median(mine.map((run) => run.tapToReady)), janky: median(mine.map((run) => run.janky)), p90: median(mine.map((run) => run.p90)), pssMb: median(mine.map((run) => run.pssMb)) });
    }
  }
}
for (const row of summary) console.log(`${row.build} ${row.pass} ${row.tab}: first ${row.tapToFirst} ms, ready ${row.tapToReady ?? '-'} ms, janky ${row.janky ?? '-'}%, p90 ${row.p90 ?? '-'} ms${row.pssMb ? `, PSS ${row.pssMb} MB` : ''} (${row.runs} runs)`);
if (out) writeFileSync(out, JSON.stringify({ tabs, holdMs, runs, summary }, null, 2));
