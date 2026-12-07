import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { adbOn, dump as readTree, find, sleep, walk } from './ui-tree.mjs';

const usage = 'usage: e2e-scale.mjs <output-dir> [--cells 1@default,2@large,...] [--screens home,chat,...] [--serial S]';
const defaultCells = '1@default,1.3@default,1.6@default,2@default,1@small,1@large,2@large';
const args = process.argv.slice(2);
const out = args[0];
if (!out || out.startsWith('--')) {
  console.error(usage);
  process.exit(2);
}
const option = (name, fallback) => {
  const at = args.indexOf(name);
  return at > 0 ? args[at + 1] : fallback;
};
const matrix = option('--cells', defaultCells)
  .split(',')
  .map((cell) => {
    const [font, display = 'default'] = cell.split('@');
    return { font: Number(font), display };
  });
const allScreens = ['home', 'chat', 'room', 'tasks', 'work', 'approvals', 'contracts', 'attendance', 'leave', 'calendar', 'settings', 'kaispace'];
const screens = option('--screens', allScreens.join(',')).split(',');
for (const screen of screens) if (!allScreens.includes(screen)) fail('unknown screen "' + screen + '"; ' + usage);
for (const { font, display } of matrix) {
  if (!['small', 'default', 'large'].includes(display)) fail('unknown display "' + display + '"; ' + usage);
  if (!(font >= 0.85 && font <= 2)) fail('font scales must be between 0.85 and 2; ' + usage);
}

for (const tool of ['tesseract', 'magick']) {
  try {
    execFileSync(tool, ['--version'], { stdio: 'ignore' });
  } catch {
    fail(tool + ' is not on PATH; the label check reads the screen with tesseract and crops it with ImageMagick');
  }
}

const pkg = 'io.kaitech.mobile';
const reachDp = 48;
const smallestDp = 24;
const labelChars = 40;
const adb = adbOn(option('--serial', process.env.ANDROID_SERIAL));
const dump = () => readTree(adb, '/sdcard/kaitech-scale.xml');
const shots = join(out, 'scale');
const crops = join(out, 'scale-ocr');

function fail(message) {
  console.error(message);
  process.exit(2);
}

const cells = () => matrix;

const said = (command) => adb('shell', command).trim();
const original = {
  font: said('settings get system font_scale'),
  density: said('wm density').match(/Override density: (\d+)/)?.[1] ?? null,
  size: said('wm size').match(/Override size: (\d+x\d+)/)?.[1] ?? null,
};
const physicalDensity = Number(said('wm density').match(/Physical density: (\d+)/)[1]);
const [physicalWidth, physicalHeight] = said('wm size').match(/Physical size: (\d+)x(\d+)/).slice(1).map(Number);

function densityFor(display, physical = physicalDensity, shortSide = Math.min(physicalWidth, physicalHeight)) {
  if (display === 'small') return Math.round(physical * 0.85);
  if (display === 'large') return Math.min(Math.floor((shortSide * 160) / 320), Math.round(physical * 1.5));
  return physical;
}

let restored = false;
function restore() {
  if (restored) return;
  restored = true;
  adb('shell', 'settings', 'put', 'system', 'font_scale', original.font === 'null' ? '1.0' : original.font);
  adb('shell', 'wm', 'density', original.density ?? 'reset');
  adb('shell', 'wm', 'size', original.size ?? 'reset');
  const now = { font: said('settings get system font_scale'), density: said('wm density').replace(/\s+/g, ' '), size: said('wm size').replace(/\s+/g, ' ') };
  lines.push('restored: font_scale ' + now.font + ', ' + now.density + ', ' + now.size);
}
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    restore();
    process.exit(130);
  });
}

const activity = said('cmd package resolve-activity --brief ' + pkg).split(/\s+/).at(-1);
let scale = 1;
const dp = (px) => Math.round((px / scale) * 10) / 10;
const box = (node) => '[' + node.left + ',' + node.top + '][' + node.right + ',' + node.bottom + ']';
const tapNode = (node) => adb('shell', 'input', 'tap', String((node.left + node.right) >> 1), String((node.top + node.bottom) >> 1));
const isText = (node) => node.cls === 'android.widget.TextView' && node.text;
const shown = (node) => node.right - node.left > 1 && node.bottom - node.top > 1;
const within = (node, outer) => node.left >= outer.left && node.right <= outer.right && node.top >= outer.top && node.bottom <= outer.bottom;
const overlap = (a, b, slack = 0) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left) - slack) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) - slack);
const ancestors = function* (node) {
  for (let up = node.parent; up && up.cls; up = up.parent) yield up;
};
const related = (a, b) => [...ancestors(a)].includes(b) || [...ancestors(b)].includes(a);

function waitFor(test, seconds = 30) {
  for (let attempt = 0; attempt < seconds; attempt++) {
    const tree = dump();
    const hit = test(tree);
    if (hit) return { tree, hit };
    sleep(1000);
  }
  return null;
}

function relaunch() {
  adb('shell', 'am', 'start', '-S', '-W', '-n', activity);
  const ready = waitFor((tree) => find(tree, 'tab-button-chat') || find(tree, 'navigation-rail'), 45);
  if (!ready) throw new Error('the app showed no tab bar after a restart; is it signed in and unlocked?');
  sleep(1500);
}

function toTabs() {
  for (let attempt = 0; attempt < 5; attempt++) {
    if (find(dump(), 'tab-button-chat')) return;
    adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
    sleep(1200);
  }
  relaunch();
}

function openTab(name, rootId) {
  toTabs();
  tapNode(find(dump(), 'tab-button-' + name));
  return waitFor((tree) => find(tree, rootId));
}

function scroller(tree, root) {
  const lists = [...walk(root)].filter((node) => node.scrollable && within(node, root) && node.bottom - node.top > (tree.children[0].bottom - tree.children[0].top) * 0.4);
  return lists.sort((a, b) => (b.right - b.left) * (b.bottom - b.top) - (a.right - a.left) * (a.bottom - a.top))[0] ?? null;
}

function openWorkModule(key, rootId) {
  const work = openTab('work', 'tab-work');
  if (!work) return null;
  for (let attempt = 0; attempt < 6; attempt++) {
    const tree = dump();
    const tile = find(tree, 'work-' + key);
    const bar = find(tree, 'tab-bar');
    if (tile && shown(tile) && (!bar || tile.bottom <= bar.top)) {
      tapNode(tile);
      return waitFor((next) => find(next, rootId));
    }
    if (!tile && attempt > 2) return null;
    const hub = find(tree, 'work-hub');
    if (!hub) return null;
    const x = String((hub.left + hub.right) >> 1);
    adb('shell', 'input', 'swipe', x, String(Math.round(hub.top + (hub.bottom - hub.top) * 0.7)), x, String(Math.round(hub.top + (hub.bottom - hub.top) * 0.3)), '400');
    sleep(900);
  }
  return null;
}

const routes = {
  home: () => openTab('home', 'tab-home'),
  chat: () => openTab('chat', 'chat-list'),
  room: () => {
    const list = openTab('chat', 'chat-list');
    if (!list) return null;
    const wanted = process.env.E2E_CHANNEL_ID ? 'conversation-' + process.env.E2E_CHANNEL_ID : null;
    const row = [...walk(list.tree)].find((node) => (wanted ? node.id === wanted : /^conversation-\d+$/.test(node.id ?? '')) && node.clickable && shown(node));
    if (!row) return null;
    tapNode(row);
    return waitFor((tree) => find(tree, 'thread-list') && find(tree, 'composer-row'));
  },
  tasks: () => openTab('tasks', 'tab-tasks'),
  work: () => openTab('work', 'tab-work'),
  approvals: () => openWorkModule('approvals', 'approvals'),
  contracts: () => openWorkModule('contracts', 'contracts'),
  attendance: () => openWorkModule('attendance', 'attendance'),
  leave: () => openWorkModule('leave', 'leave'),
  calendar: () => openWorkModule('calendar', 'calendar'),
  kaispace: () => openWorkModule('kaispace', 'kaispace-lobby'),
  settings: () => {
    const work = openTab('work', 'tab-work');
    const button = work && find(work.tree, 'open-settings');
    if (!button) return null;
    tapNode(button);
    return waitFor((tree) => find(tree, 'settings'));
  },
};

function settle() {
  let last = '';
  for (let attempt = 0; attempt < 12; attempt++) {
    const tree = dump();
    const now = [...walk(tree)].filter(isText).map((node) => node.text + box(node)).join('|');
    if (now === last && !/-loading$/.test([...walk(tree)].map((node) => node.id).join(' '))) return tree;
    last = now;
    sleep(700);
  }
  return dump();
}

function ocr(png, labels) {
  rmSync(crops, { recursive: true, force: true });
  mkdirSync(crops, { recursive: true });
  const files = labels.map((label, index) => {
    const file = join(crops, index + '.png');
    const geometry = label.right - label.left + 'x' + (label.bottom - label.top) + '+' + label.left + '+' + label.top;
    execFileSync('magick', [png, '-crop', geometry, '+repage', '-colorspace', 'Gray', '-fx', 'mean<0.5?1-u:u', '-resize', '300%', '-bordercolor', 'white', '-border', '24', file]);
    return file;
  });
  if (!files.length) return [];
  writeFileSync(join(crops, 'list.txt'), files.join('\n') + '\n');
  const text = execFileSync('tesseract', [join(crops, 'list.txt'), 'stdout', '--psm', '6'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const pages = text.split('\f');
  rmSync(crops, { recursive: true, force: true });
  return files.map((_, index) => (pages[index] ?? '').replace(/\s+/g, ' ').trim());
}

const plain = (text) => text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
const dots = /(\.\.|…)\s*$/;

function truncated(expected, seen) {
  const want = plain(expected);
  const got = plain(seen);
  if (want.length < 3) return false;
  if (dots.test(seen) && !dots.test(expected) && got.length < want.length) return true;
  return got.length > 0 && got.length <= want.length - 3 && want.startsWith(got.slice(0, Math.min(3, got.length)));
}

function actionLabels(tree, root) {
  const labels = [];
  for (const control of walk(root)) {
    if (!control.clickable || !shown(control)) continue;
    const texts = [...walk(control)].filter((node) => isText(node) && shown(node));
    const words = texts.map((node) => node.text).join(' ');
    if (!texts.length || texts.length > 2 || words.length > labelChars) continue;
    for (const node of texts) if (plain(node.text).length >= 3) labels.push({ ...node, control });
  }
  return labels;
}

let navigation = null;
function navigationTop() {
  if (navigation === null) {
    const frame = said('dumpsys window displays').match(/type=navigationBars frame=\[-?\d+,(-?\d+)\]\[-?\d+,(-?\d+)\]/);
    navigation = frame && Number(frame[2]) > Number(frame[1]) ? Number(frame[1]) : Infinity;
  }
  return navigation;
}

function viewport(node, tree) {
  const screen = tree.children[0];
  let edge = { left: screen.left, top: screen.top, right: screen.right, bottom: screen.bottom };
  for (const up of ancestors(node)) {
    if (!up.scrollable) continue;
    edge = { left: Math.max(edge.left, up.left), top: Math.max(edge.top, up.top), right: Math.min(edge.right, up.right), bottom: Math.min(edge.bottom, up.bottom) };
  }
  const bar = find(tree, 'tab-bar');
  if (bar && !within(node, bar)) edge.bottom = Math.min(edge.bottom, bar.top);
  edge.bottom = Math.min(edge.bottom, navigationTop());
  return edge;
}

function whole(node, tree) {
  const edge = viewport(node, tree);
  return node.left >= edge.left && node.right <= edge.right && node.top > edge.top && node.bottom < edge.bottom;
}

function check(screen, tree, root, png, problems) {
  const width = tree.children[0].right;
  const app = [...walk(root)];
  const horizontal = app.filter((node) => node.scrollable && node.right - node.left > node.bottom - node.top);
  for (const node of app.filter((one) => isText(one) && shown(one))) {
    const scrolls = horizontal.some((list) => [...ancestors(node)].includes(list));
    if (!scrolls && (node.left < 0 || node.right > width)) problems.push('overflow: "' + node.text.slice(0, 40) + '" ' + box(node) + ' runs past the screen edge outside a scrolling row');
  }
  const targets = app.filter((node) => node.clickable && shown(node) && whole(node, tree));
  const small = (node) => Math.max(dp(node.right - node.left), dp(node.bottom - node.top)) < reachDp - 0.5;
  const reachOf = (node) => {
    const half = (reachDp * scale) / 2;
    const x = (node.left + node.right) / 2;
    const y = (node.top + node.bottom) / 2;
    return { left: Math.min(node.left, x - half), right: Math.max(node.right, x + half), top: Math.min(node.top, y - half), bottom: Math.max(node.bottom, y + half) };
  };
  const slack = Math.ceil(scale);
  for (const node of targets) {
    const wide = dp(node.right - node.left);
    const tall = dp(node.bottom - node.top);
    const label = node.desc || [...walk(node)].find(isText)?.text || node.id || node.cls;
    if (Math.min(wide, tall) < smallestDp - 0.5) {
      problems.push('target: "' + String(label).slice(0, 40) + '" ' + box(node) + ' is ' + wide + 'x' + tall + 'dp, under ' + smallestDp + 'dp');
      continue;
    }
    if (!small(node)) continue;
    const tiled = (other) => other.parent === node.parent && Math.abs(other.bottom - other.top - (node.bottom - node.top)) <= 2 && Math.abs(other.right - other.left - (node.right - node.left)) <= 2 && overlap(other, { ...node, left: node.left - slack, right: node.right + slack, top: node.top - slack, bottom: node.bottom + slack }) > 0;
    const neighbour = targets.find((other) => other !== node && small(other) && !related(node, other) && !tiled(other) && overlap(reachOf(node), reachOf(other), slack) > 0);
    if (neighbour) problems.push('target: "' + String(label).slice(0, 40) + '" ' + box(node) + ' is ' + wide + 'x' + tall + 'dp and its ' + reachDp + 'dp reach runs into the reach of "' + String(neighbour.desc || neighbour.id || '').slice(0, 30) + '" ' + box(neighbour));
  }
  const labels = actionLabels(tree, root).filter((label) => whole(label, tree));
  const seen = ocr(png, labels);
  labels.forEach((label, index) => {
    if (truncated(label.text, seen[index])) problems.push('cut: "' + label.text + '" ' + box(label) + ' reads "' + seen[index] + '" on screen');
  });
}

function scrollToEnd(root) {
  let tree = dump();
  let list = scroller(tree, root);
  if (!list) return { tree, reached: true, swipes: 0 };
  let last = '';
  let same = 0;
  let swipes = 0;
  for (; swipes < 25 && same < 2; swipes++) {
    const floor = Math.min(list.bottom, ...['tab-bar', 'composer'].map((id) => find(tree, id)?.top ?? Infinity), ...[...walk(tree)].filter((node) => /-surface$/.test(node.id ?? '') && node.id !== 'app-bar-surface').map((node) => node.top));
    const from = Math.round(Math.min(list.top + (list.bottom - list.top) * 0.6, floor - 24 * scale));
    const to = Math.round(list.top + (from - list.top) * 0.2);
    const x = String(Math.round(list.left + (list.right - list.left) * 0.25));
    adb('shell', 'input', 'swipe', x, String(from), x, String(to), '250');
    sleep(900);
    tree = dump();
    list = find(tree, list.id) ?? scroller(tree, tree) ?? list;
    const now = [...walk(tree)].filter(isText).map((node) => node.text + box(node)).join('|');
    same = now === last ? same + 1 : 0;
    last = now;
  }
  return { tree, reached: same >= 2, swipes };
}

function covered(tree, problems) {
  const overlays = [...walk(tree)].filter((node) => shown(node) && (node.id === 'tab-bar' || (/-surface$/.test(node.id ?? '') && node.id !== 'app-bar-surface')));
  for (const node of [...walk(tree)].filter((one) => isText(one) && shown(one))) {
    const owner = [node, ...ancestors(node)].find((one) => one.clickable) ?? node;
    for (const overlay of overlays) {
      if ([...ancestors(node)].includes(overlay) || within(owner, overlay)) continue;
      const hidden = overlap(node, overlay);
      if (hidden > (node.right - node.left) * 2) problems.push('covered: "' + node.text.slice(0, 40) + '" ' + box(node) + ' sits under ' + overlay.id + ' ' + box(overlay) + ' at the end of the list');
    }
  }
}

const roots = { home: 'tab-home', chat: 'chat-list', room: 'thread-list', tasks: 'tab-tasks', work: 'tab-work', approvals: 'approvals', contracts: 'contracts', attendance: 'attendance', leave: 'leave', calendar: 'calendar', settings: 'settings', kaispace: 'kaispace-lobby' };
const lines = [];
const results = [];
mkdirSync(shots, { recursive: true });
const started = Date.now();
try {
  lines.push('device: ' + physicalWidth + 'x' + physicalHeight + ' px, density ' + physicalDensity + ', font_scale ' + original.font + (original.density ? ', density override ' + original.density : '') + (original.size ? ', size override ' + original.size : ''));
  for (const cell of cells()) {
    const density = densityFor(cell.display);
    adb('shell', 'settings', 'put', 'system', 'font_scale', String(cell.font));
    adb('shell', 'wm', 'density', cell.display === 'default' && !original.density ? 'reset' : String(density));
    scale = density / 160;
    navigation = null;
    relaunch();
    const name = 'f' + cell.font + '-' + cell.display;
    lines.push('cell ' + name + ': font_scale ' + cell.font + ', density ' + density + ' (' + dp(Math.min(physicalWidth, physicalHeight)) + 'dp wide)');
    for (const screen of screens) {
      const begun = Date.now();
      let opened;
      try {
        opened = routes[screen]();
      } catch (error) {
        opened = null;
        lines.push('  ' + screen + ': ' + error.message);
      }
      if (!opened) {
        results.push({ cell: name, screen, skipped: true });
        lines.push('  ' + screen + ': not offered to this account or did not open, skipped');
        continue;
      }
      let tree = settle();
      const problems = [];
      const root = find(tree, roots[screen]) ?? tree;
      const png = join(shots, screen + '-' + name + '.png');
      writeFileSync(png, execFileSync('adb', [...(process.env.ANDROID_SERIAL ? ['-s', process.env.ANDROID_SERIAL] : []), 'exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 }));
      check(screen, tree, root, png, problems);
      if (screen !== 'room' && screen !== 'work' && screen !== 'settings') {
        const end = scrollToEnd(root);
        tree = end.tree;
        if (end.swipes) {
          const endPng = join(shots, screen + '-end-' + name + '.png');
          writeFileSync(endPng, execFileSync('adb', [...(process.env.ANDROID_SERIAL ? ['-s', process.env.ANDROID_SERIAL] : []), 'exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 }));
          if (end.reached) covered(tree, problems);
          else problems.push('end: the list did not stop after ' + end.swipes + ' swipes, so its end was not checked');
        } else covered(tree, problems);
      }
      const unique = [...new Set(problems)];
      results.push({ cell: name, screen, problems: unique, seconds: Math.round((Date.now() - begun) / 100) / 10 });
      lines.push('  ' + screen + ': ' + (unique.length ? unique.length + ' problem(s)' : 'ok') + ' (' + Math.round((Date.now() - begun) / 1000) + ' s)');
      for (const problem of unique) lines.push('    ' + problem);
    }
  }
} finally {
  restore();
}
const failed = results.filter((one) => one.problems?.length);
lines.push('total: ' + results.length + ' screens in ' + cells().length + ' cells, ' + failed.length + ' with problems, ' + results.filter((one) => one.skipped).length + ' skipped, ' + Math.round((Date.now() - started) / 1000) + ' s');
writeFileSync(join(out, 'scale.txt'), lines.join('\n') + '\n');
writeFileSync(join(out, 'scale.json'), JSON.stringify({ original, physicalDensity, cells: cells(), results }, null, 2));
console.log(lines.join('\n'));
for (const one of failed) for (const problem of one.problems) console.error('::error::' + one.screen + ' ' + one.cell + ': ' + problem);
process.exit(failed.length ? 1 : 0);
