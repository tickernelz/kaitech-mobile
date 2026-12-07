export type EmbedEvent =
  | { type: 'ready' }
  | { type: 'left' }
  | { type: 'taken_over' }
  | { type: 'removed'; reason: 'kicked' | 'room_deleted'; message: string }
  | { type: 'session_ended'; reason: 'superseded' | 'expired' }
  | { type: 'fatal'; reason: 'room_not_found' | 'crashed'; message: string };

export const embedSource = 'kaispace-embed';

type Raw = Record<string, unknown>;

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function roomUrl(baseUrl: string, slug: string, zone: string | null = null): string {
  return `${baseUrl}/login?join=${encodeURIComponent(slug)}&embed=mobile${zone ? `&zone=${encodeURIComponent(zone)}` : ''}`;
}

export function originOf(url: string): string | null {
  const match = /^(https?:\/\/[^/?#\s]+)/i.exec(url);
  return match ? match[1].toLowerCase() : null;
}

export function staysInRoom(url: string, baseUrl: string): boolean {
  if (url === 'about:blank' || url.startsWith('blob:')) return true;
  const origin = originOf(url);
  return origin !== null && origin === originOf(baseUrl);
}

export function opensOutside(url: string): boolean {
  return /^https?:\/\//i.test(url) || /^(mailto|tel):/i.test(url);
}

export function signInScript(token: string): string {
  return `try{localStorage.setItem('vm_token',${JSON.stringify(token)});}catch(e){}true;`;
}

export const signOutScript = "try{localStorage.removeItem('vm_token');}catch(e){}true;";

export const backScript = `if(window.kaispaceEmbed){window.kaispaceEmbed.back();}else if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(JSON.stringify({source:'${embedSource}',type:'left'}));}true;`;

export function embedEvent(data: string): EmbedEvent | null {
  let raw: Raw;
  try {
    const parsed: unknown = JSON.parse(data);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    raw = parsed as Raw;
  } catch {
    return null;
  }
  if (raw.source !== embedSource) return null;
  switch (raw.type) {
    case 'ready':
    case 'left':
    case 'taken_over':
      return { type: raw.type };
    case 'removed':
      return raw.reason === 'kicked' || raw.reason === 'room_deleted' ? { type: 'removed', reason: raw.reason, message: text(raw.message) } : null;
    case 'session_ended':
      return raw.reason === 'superseded' || raw.reason === 'expired' ? { type: 'session_ended', reason: raw.reason } : null;
    case 'fatal':
      return raw.reason === 'room_not_found' || raw.reason === 'crashed' ? { type: 'fatal', reason: raw.reason, message: text(raw.message) } : null;
    default:
      return null;
  }
}
