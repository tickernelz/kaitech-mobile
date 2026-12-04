import { Realtime, subscribeFrame } from '../src/features/chat/realtime';

type Sent = { event_name: string; data: { channels: string[]; last: number } };

class FakeSocket {
  static last: FakeSocket | null = null;
  readyState = 0;
  sent: Sent[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    FakeSocket.last = this;
  }
  send(raw: string) {
    this.sent.push(JSON.parse(raw) as Sent);
  }
  close() {
    this.readyState = 3;
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
}

const client = { cookie: () => Promise.resolve('session_id=x'), websocketUrl: () => 'wss://lab0.test/websocket', origin: 'https://lab0.test' };

beforeEach(() => {
  FakeSocket.last = null;
  (globalThis as unknown as { WebSocket: unknown }).WebSocket = FakeSocket;
});

async function opened(realtime: Realtime): Promise<FakeSocket> {
  realtime.start();
  await new Promise((resolve) => setTimeout(resolve, 0));
  const socket = FakeSocket.last as FakeSocket;
  socket.open();
  return socket;
}

describe('realtime channels', () => {
  it('writes the bus subscribe frame with the extra channels', () => {
    expect(JSON.parse(subscribeFrame(['ck.flow/12'], 7))).toEqual({ event_name: 'subscribe', data: { channels: ['ck.flow/12'], last: 7 } });
  });

  it('subscribes channels added before the socket opens', async () => {
    const realtime = new Realtime(client as never, () => undefined, () => undefined);
    realtime.listen('ck.flow/12');
    const socket = await opened(realtime);
    expect(socket.sent.at(-1)?.data.channels).toEqual(['ck.flow/12']);
    realtime.stop();
  });

  it('resubscribes when a channel is added or forgotten on an open socket', async () => {
    const realtime = new Realtime(client as never, () => undefined, () => undefined);
    const socket = await opened(realtime);
    realtime.listen('ck.programme/40');
    expect(socket.sent.at(-1)?.data.channels).toEqual(['ck.programme/40']);
    realtime.listen('ck.programme/40');
    expect(socket.sent).toHaveLength(2);
    realtime.forget('ck.programme/40');
    expect(socket.sent.at(-1)?.data.channels).toEqual([]);
    realtime.stop();
  });
});
