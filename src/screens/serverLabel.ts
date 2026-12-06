export function serverLabel(origin: string): string {
  const host = origin.replace(/^https:\/\//, '').split(/[:/]/)[0];
  const first = host.split('.')[0];
  return first && host.split('.').length > 2 ? first : host;
}
