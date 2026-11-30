export const captionLimit = 1024;
export const batchFiles = 30;

export function cleanCaption(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, captionLimit) : '';
}

export function bubbles<T>(files: [T, string][]): [T[], string][] {
  if (!files.length) return [];
  const captions = new Set(files.map(([, caption]) => caption));
  if (captions.size === 1) return [[files.map(([file]) => file), files[0][1]]];
  const split: [T[], string][] = [];
  for (const [file, caption] of files) {
    const last = split[split.length - 1];
    if (caption) split.push([[file], caption]);
    else if (last && !last[1]) last[0].push(file);
    else split.push([[file], '']);
  }
  return split;
}

export function fileBubbles<T extends { caption?: string }>(files: T[]): T[][] {
  return bubbles(files.map((file): [T, string] => [file, cleanCaption(file.caption)])).map(([group]) => group);
}

export function captionsFor(files: { caption?: string }[], attachmentIds: number[]): Record<string, string> | null {
  if (files.length < 2) return null;
  const captions: Record<string, string> = {};
  files.forEach((file, index) => {
    const caption = cleanCaption(file.caption);
    const attachmentId = attachmentIds[index];
    if (caption && attachmentId) captions[String(attachmentId)] = caption;
  });
  return Object.keys(captions).length ? captions : null;
}
