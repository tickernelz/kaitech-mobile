export type Size = { width: number; height: number };

export function fitScale(content: Size, viewport: Size): number {
  if (!content.width || !content.height || !viewport.width || !viewport.height) return 1;
  return Math.min(viewport.width / content.width, viewport.height / content.height);
}

export function panLimit(content: number, viewport: number, scale: number): number {
  return Math.max(0, (content * scale - viewport) / 2);
}

export function centeredOffset(content: number, viewport: number): number {
  return (viewport - content) / 2;
}
