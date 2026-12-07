#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const source = process.argv[2];
if (!source) {
  console.error('usage: node scripts/figcraft-spec.mjs <Kaitim-Android.figcraft | document.json>');
  process.exit(2);
}

const root = join(import.meta.dirname, '..');
const raw = source.endsWith('.json') ? readFileSync(source) : execFileSync('unzip', ['-p', source, 'document.json'], { maxBuffer: 256 * 1024 * 1024 });
const doc = JSON.parse(raw.toString('utf8'));
const digest = createHash('sha256').update(readFileSync(source)).digest('hex');
const node = (id) => doc.nodes[String(id)];
const variables = new Map(doc.variables.variables.map((variable) => [variable.id, variable.name]));
const styles = new Map(doc.styles.map((style) => [style.id, style.name]));

const num = (value) => String(Math.round(value * 100) / 100);
function hex({ r, g, b, a = 1 }, opacity = 1) {
  const channel = (value) => Math.round(value * 255).toString(16).padStart(2, '0').toUpperCase();
  const alpha = a * opacity;
  return `#${channel(r)}${channel(g)}${channel(b)}${alpha < 0.999 ? channel(alpha) : ''}`;
}
function paint(entry) {
  if (entry.visible === false) return null;
  if (entry.type === 'solid') return hex(entry.color, entry.opacity ?? 1);
  if (entry.type?.includes('gradient')) return `${entry.type}(${(entry.stops ?? []).map((stop) => hex(stop.color)).join(', ')})`;
  return entry.type;
}
function token(entry, key) {
  const id = entry.bound?.[key];
  return id ? `\`${variables.get(id) ?? id}\`` : null;
}
function paints(list, entry, key) {
  const shown = (list ?? []).map(paint).filter(Boolean);
  if (!shown.length) return null;
  const name = token(entry, key);
  return name ? `${name} ${shown.join(' + ')}` : shown.join(' + ');
}

const weights = { Regular: 400, Medium: 500, SemiBold: 600, Bold: 700, ExtraBold: 800 };

function describe(entry) {
  const parts = [];
  const sizing = entry.child_layout;
  const fixed = (axis) => (sizing?.[axis] === 'fill' ? 'fill' : sizing?.[axis] === 'hug' ? 'hug' : null);
  const width = fixed('sizing_h');
  const height = fixed('sizing_v');
  parts.push(`${num(entry.width ?? 0)} x ${num(entry.height ?? 0)}${width || height ? ` (w ${width ?? 'fixed'}, h ${height ?? 'fixed'})` : ''}`);
  if (sizing?.absolute && entry.transform) parts.push(`absolute at ${num(entry.transform[4])}, ${num(entry.transform[5])}`);
  const fill = paints(entry.fills, entry, 'fill');
  if (fill && entry.type !== 'text') parts.push(`fill ${fill}`);
  const stroke = paints(entry.strokes, entry, 'stroke');
  if (stroke) {
    const line = entry.stroke ?? {};
    const sides = Array.isArray(line.sides) ? ` sides t${num(line.sides[0])} r${num(line.sides[1])} b${num(line.sides[2])} l${num(line.sides[3])}` : '';
    const dashes = line.dashes?.length ? ` dash ${line.dashes.map(num).join('/')}` : '';
    parts.push(`stroke ${stroke} ${num(line.weight ?? 1)} ${line.align ?? ''}${sides}${dashes}`.trimEnd());
  }
  const radii = entry.corners?.radii;
  if (radii?.some(Boolean)) parts.push(`radius ${new Set(radii).size === 1 ? num(radii[0]) : radii.map(num).join('/')}`);
  for (const effect of entry.effects ?? []) {
    if (effect.visible === false) continue;
    const [x, y] = effect.offset ?? [0, 0];
    parts.push(`${effect.type} x ${num(x)} y ${num(y)} blur ${num(effect.radius ?? 0)} spread ${num(effect.spread ?? 0)} ${hex(effect.color)}`);
  }
  const layout = entry.layout;
  if (layout && layout.mode && layout.mode !== 'none') {
    const [top, right, bottom, left] = layout.padding ?? [0, 0, 0, 0];
    parts.push(`${layout.mode} gap ${num(layout.gap ?? 0)} padding ${num(top)} ${num(right)} ${num(bottom)} ${num(left)} main ${layout.main_align} cross ${layout.cross_align}${layout.wrap ? ' wrap' : ''}`);
  }
  if (entry.opacity !== undefined && entry.opacity < 1) parts.push(`opacity ${num(entry.opacity)}`);
  if (entry.type === 'text') {
    const style = entry.style ?? {};
    const named = styles.get(style.style_id ?? entry.styles?.text);
    const spacing = style.letter_spacing?.value ? ` tracking ${num(style.letter_spacing.value)}${style.letter_spacing.unit === 'percent' ? '%' : ''}` : '';
    parts.push(`${named ? `\`${named}\` ` : ''}${style.font_family} ${weights[style.font_style] ?? style.font_style} ${num(style.font_size)}/${num(style.line_height?.value ?? 0)}${spacing}`);
    if (fill) parts.push(`colour ${fill}`);
    if (style.case && style.case !== 'original') parts.push(`case ${style.case}`);
    if (entry.align_h) parts.push(`align ${entry.align_h}`);
    if (entry.max_lines) parts.push(`max ${entry.max_lines} line${entry.max_lines > 1 ? 's' : ''}`);
    const features = Object.entries(entry.features ?? {}).filter(([, on]) => on).map(([name]) => name);
    if (features.length) parts.push(`features ${features.join(',')}`);
  }
  return parts.join('; ');
}

const escape = (text) => text.replaceAll('\n', ' / ').replaceAll('`', "'");

function tree(id, depth, out) {
  const entry = node(id);
  if (!entry || entry.visible === false) return;
  const pad = '  '.repeat(depth);
  if (entry.type === 'text') {
    out.push(`${pad}- text "${escape(entry.characters ?? '')}": ${describe(entry)}`);
    return;
  }
  if (entry.type === 'vector') {
    out.push(`${pad}- icon \`${entry.name}\`: ${describe(entry)}`);
    return;
  }
  out.push(`${pad}- ${entry.type} **${escape(entry.name)}**: ${describe(entry)}`);
  for (const child of entry.children ?? []) tree(child, depth + 1, out);
}

const slug = (name) =>
  name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const header = (title, intro) => [
  `# ${title}`,
  '',
  `Generated by \`node scripts/figcraft-spec.mjs <file>\` from \`${basename(source)}\` (sha256 \`${digest}\`). Do not edit by hand; regenerate when the design file changes. How to read it: [README](README.md).`,
  '',
  intro,
  '',
];

const outDir = join(root, 'docs', 'design', 'spec');
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const pageNamed = (name) => doc.pages.map(node).find((page) => page.name === name);
const light = pageNamed('Layar · Teduh Terang');
const dark = pageNamed('Layar · Teduh Gelap');
const system = pageNamed('Sistem');
if (!light || !dark || !system) throw new Error('design file is missing a phone or system page');

const darkFrames = new Map();
for (const child of dark.children ?? []) {
  const entry = node(child);
  for (const frameId of entry.type === 'section' ? entry.children ?? [] : [child]) darkFrames.set(node(frameId).name, frameId);
}

const written = [];
for (const sectionId of light.children ?? []) {
  const section = node(sectionId);
  if (section.type !== 'section') continue;
  const frames = (section.children ?? []).map(node).filter((entry) => entry.type === 'frame');
  const sizes = [...new Set(frames.map((frame) => `${num(frame.width ?? 0)} x ${num(frame.height ?? 0)} dp`))];
  const sizeNote = sizes.length === 1 ? `, ${sizes[0]} each` : '';
  const lines = header(`${section.name} (Teduh Terang)`, `Phone frames of the section "${section.name}" on the page "${light.name}"${sizeNote}. Colours name their design variable; the same variable resolves to its Teduh Gelap value in dark mode.`);
  for (const frame of frames) {
    const twin = darkFrames.get(frame.name);
    lines.push(`## ${frame.name}`, '', `Node ${frame.id}${twin ? `; dark frame node ${twin} on "${dark.name}"` : ''}.`, '');
    const out = [];
    tree(frame.id, 0, out);
    lines.push(...out, '');
  }
  const file = `${slug(section.name)}.md`;
  const builtAs = join(root, 'docs', 'design', 'built-as', file);
  if (existsSync(builtAs)) lines.push(readFileSync(builtAs, 'utf8').trimEnd(), '');
  writeFileSync(join(outDir, file), lines.join('\n'));
  written.push({ file, title: section.name, frames: frames.map((frame) => frame.name) });
}

const systemLines = header('System (Sistem)', `The frames of the page "${system.name}": type scale, shared components and colour tokens.`);
for (const frameId of system.children ?? []) {
  const frame = node(frameId);
  systemLines.push(`## ${frame.name}`, '', `Node ${frame.id}.`, '');
  const out = [];
  tree(frame.id, 0, out);
  systemLines.push(...out, '');
}
writeFileSync(join(outDir, 'system.md'), systemLines.join('\n'));

const tablet = pageNamed('Layar · Tablet');
if (!tablet) throw new Error('design file is missing the tablet page');
const tabletFrames = (tablet.children ?? []).flatMap((id) => (node(id).type === 'section' ? node(id).children ?? [] : [id])).map(node).filter((entry) => entry.type === 'frame');
const tabletLines = header('Tablet (Layar · Tablet)', `The ${tabletFrames.length} frames of the page "${tablet.name}": the same screens laid out for a 1280 x 800 dp landscape or 800 x 1280 dp portrait tablet, with the navigation rail and side-by-side panels.`);
for (const frame of tabletFrames) {
  tabletLines.push(`## ${frame.name} (${num(frame.width ?? 0)} x ${num(frame.height ?? 0)})`, '', `Node ${frame.id}.`, '');
  const out = [];
  tree(frame.id, 0, out);
  tabletLines.push(...out, '');
}
writeFileSync(join(outDir, 'tablet.md'), tabletLines.join('\n'));

const modes = doc.variables.collections[0].modes;
const tokenLines = ['| Variable | ' + modes.map((mode) => mode.name).join(' | ') + ' |', '| --- |' + modes.map(() => ' --- |').join('')];
for (const variable of doc.variables.variables) {
  tokenLines.push(`| \`${variable.name}\` | ${modes.map((mode) => { const value = variable.values[mode.id]; return value?.type === 'color' ? hex(value.value) : String(value?.value ?? ''); }).join(' | ')} |`);
}
const textLines = ['| Style | Family | Weight | Size | Line height | Tracking |', '| --- | --- | --- | --- | --- | --- |'];
for (const style of doc.styles.filter((entry) => entry.type === 'text')) {
  const value = style.style;
  textLines.push(`| \`${style.name}\` | ${value.font_family} | ${weights[value.font_style] ?? value.font_style} | ${num(value.font_size)} | ${num(value.line_height?.value ?? 0)} | ${num(value.letter_spacing?.value ?? 0)}${value.letter_spacing?.unit === 'percent' ? '%' : ''} |`);
}

const readme = [
  '# Kaitim Android screen specification',
  '',
  `Generated by \`node scripts/figcraft-spec.mjs <file>\` from \`${basename(source)}\` (sha256 \`${digest}\`). Do not edit by hand; regenerate when the design file changes.`,
  '',
  'The design file is the source of truth for every phone screen (ZHA-9313): a screen is done when it matches its frame here in colour, type, spacing, radius, stroke, shadow, size, icons, element order and text. The app reads colours and text styles from `src/theme/kaitech.json` (`scripts/figcraft.mjs`); these pages hold the rest.',
  '',
  'Where Zhafron decided that a screen ships differently from its frame, the page ends with a section copied from `docs/design/built-as/<page>.md` (today the chat composer, ZHA-9497); a design check reads that section instead of the frames it names.',
  '',
  '## How to read a frame',
  '',
  'Each frame is its layer tree, top to bottom in drawing order, one line per layer:',
  '',
  '- `W x H (w fill|hug|fixed, h ...)`: size in dp and how the layer sizes inside an auto-layout parent.',
  '- `fill`, `stroke`, `colour`: the design variable in backticks, then the value it has in Teduh Terang. A value without a variable is a literal in the design.',
  '- `stroke ... inside sides t1 r0 b0 l0`: stroke weight, alignment and, when only some sides are drawn, the weight per side.',
  '- `radius`: corner radius, one value or top-left/top-right/bottom-right/bottom-left. 99 or more means fully rounded.',
  '- `dropShadow x y blur spread colour`: the only effect the design uses. There is no blur, glass or see-through surface anywhere in the file.',
  '- `horizontal|vertical gap G padding T R B L main M cross C`: auto layout, the same as a React Native flex row or column with `gap`, padding and `justifyContent` (main) and `alignItems` (cross).',
  '- `text "..."`: the copy as written, then the `Kaitim/*` text style, family, weight and size/line height.',
  '- `icon name`: an icon from the Kaitech set; `:f` marks the filled variant.',
  '',
  '## Pages',
  '',
  '- [System](system.md): type scale, components, colour tokens.',
  `- [Tablet](tablet.md): ${tabletFrames.map((frame) => frame.name).join(', ')}.`,
  ...written.map((entry) => `- [${entry.title}](${entry.file}): ${entry.frames.join(', ')}.`),
  '',
  `Dark mode: the page "${dark.name}" redraws ${darkFrames.size} of these frames with the Teduh Gelap mode; each frame above names its dark twin. Desktop frames are indexed in [screens.md](../screens.md).`,
  '',
  '## Colour variables',
  '',
  ...tokenLines,
  '',
  '## Text styles',
  '',
  ...textLines,
  '',
];
writeFileSync(join(outDir, 'README.md'), readme.join('\n'));
console.log(`${written.length} sections, ${written.reduce((sum, entry) => sum + entry.frames.length, 0)} frames, system page, README`);
