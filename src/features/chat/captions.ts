export const captionLimit = 1024;

export function cleanCaption(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, captionLimit) : '';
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
