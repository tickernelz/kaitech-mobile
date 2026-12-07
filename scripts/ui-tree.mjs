import { execFileSync } from 'node:child_process';

export function adbOn(serial) {
  return (...args) => execFileSync('adb', [...(serial ? ['-s', serial] : []), ...args], { encoding: 'utf8', maxBuffer: 64 << 20 });
}

export const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

export function parse(xml) {
  const root = { children: [] };
  const stack = [root];
  for (const match of xml.matchAll(/<node ([^>]*?)(\/?)>|<\/node>/g)) {
    if (match[0] === '</node>') {
      stack.pop();
      continue;
    }
    const attrs = Object.fromEntries([...match[1].matchAll(/([\w-]+)="([^"]*)"/g)].map((pair) => [pair[1], pair[2]]));
    const [left, top, right, bottom] = attrs.bounds.match(/-?\d+/g).map(Number);
    const node = {
      id: attrs['resource-id'],
      text: attrs.text,
      desc: attrs['content-desc'],
      cls: attrs.class,
      pkg: attrs.package,
      clickable: attrs.clickable === 'true',
      scrollable: attrs.scrollable === 'true',
      left,
      top,
      right,
      bottom,
      parent: stack.at(-1),
      children: [],
    };
    stack.at(-1).children.push(node);
    if (!match[2]) stack.push(node);
  }
  return root;
}

export function* walk(node) {
  for (const child of node.children) {
    yield child;
    yield* walk(child);
  }
}

export const find = (node, id) => [...walk(node)].find((one) => one.id === id);

export function dump(adb, file = '/sdcard/kaitech-layout.xml') {
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      adb('shell', 'uiautomator', 'dump', file);
      const xml = adb('shell', 'cat', file);
      if (xml.includes('io.kaitech.mobile')) return parse(xml);
    } catch {}
    sleep(1000);
  }
  throw new Error('uiautomator dump has no io.kaitech.mobile node');
}
