#!/usr/bin/env node
import { Buffer } from 'node:buffer';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readFileSync as read, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';

const baseState = process.env.CALL_PEER_STATE ?? joinPath(tmpdir(), 'kaitech-call-peer.json');
const action = process.argv[2] ?? 'state';
const basePort = Number(process.env.CALL_PEER_PORT ?? 8765);
const count = Number(process.env.CALL_PEERS ?? 1);
if (!Number.isInteger(count) || count < 1) throw new Error('CALL_PEERS must be a whole number from 1, not ' + process.env.CALL_PEERS);

function peerOf(index) {
  const suffix = index === 1 ? '' : '_' + index;
  return {
    index,
    loginKey: 'CALL_LOGIN' + suffix,
    passwordKey: 'CALL_PASSWORD' + suffix,
    port: basePort + index - 1,
    statePath: index === 1 ? baseState : baseState.replace(/(\.json)?$/, '-' + index + '.json'),
  };
}

function peers() {
  return Array.from({ length: count }, (_, at) => peerOf(at + 1));
}

function config(peer) {
  const host = (process.env.CALL_SERVER ?? '').replace(/^https?:\/\//, '').replace(/\/$/, '');
  const missing = ['CALL_DB', peer.loginKey, peer.passwordKey, 'CALL_CHANNEL_ID'].filter((key) => !process.env[key]);
  if (!host) missing.unshift('CALL_SERVER');
  if (missing.length) throw new Error('missing ' + missing.join(', '));
  return {
    origin: 'https://' + host,
    db: process.env.CALL_DB,
    login: process.env[peer.loginKey],
    password: process.env[peer.passwordKey],
    channelId: Number(process.env.CALL_CHANNEL_ID),
    video: process.env.CALL_VIDEO !== '0',
    holdMs: Number(process.env.CALL_PEER_HOLD_MS ?? 0),
    joinOnCommand: process.env.CALL_PEER_JOIN === 'command',
  };
}

function writeState(statePath, next) {
  writeFileSync(statePath, JSON.stringify(next, null, 2));
}

function readState(statePath) {
  if (!existsSync(statePath)) return null;
  try {
    return JSON.parse(readFileSync(statePath, 'utf8'));
  } catch {
    return null;
  }
}

function cookieOf(headers) {
  const raw = headers.get('set-cookie') ?? '';
  const match = /session_id=([^;]+)/.exec(raw);
  return match ? 'session_id=' + match[1] : '';
}

async function rpc(origin, path, params, cookie) {
  const answer = await fetch(origin + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify({ jsonrpc: '2.0', method: 'call', id: 1, params }),
  });
  const body = await answer.json();
  if (body.error) throw new Error(path + ': ' + (body.error.data?.message ?? body.error.message ?? 'failed'));
  return { result: body.result, cookie: cookieOf(answer.headers) };
}

async function login(cfg) {
  const answer = await rpc(cfg.origin, '/web/session/authenticate', { db: cfg.db, login: cfg.login, password: cfg.password });
  if (!answer.cookie) throw new Error('no session cookie');
  return answer.cookie;
}

async function joinRoom(cfg, cookie) {
  const answer = await rpc(cfg.origin, '/mail/rtc/channel/join_call', { channel_id: cfg.channelId, camera: cfg.video }, cookie);
  const rtc = answer.result?.Rtc ?? answer.result?.rtc ?? {};
  const info = rtc.serverInfo ?? {};
  if (!info.url || !info.jsonWebToken) throw new Error('the call has no livekit room');
  return { url: info.url, token: info.jsonWebToken, sessionId: Number(rtc.localSession ?? 0) };
}

const page = [
  '<!doctype html><html><head><meta charset="utf-8"><title>call peer</title></head>',
  '<body style="font-family: sans-serif"><h1>Kaitech call peer</h1><pre id="log"></pre>',
  '<script src="/livekit-client.umd.js"></script><script src="/peer.js"></script>',
  '</body></html>',
].join('');

const peerScript = `
const out = document.getElementById('log');
const state = { connected: false, participants: [], speakers: [], remoteAudio: 0, audioPlays: 0, recording: false, screens: [], sharing: false, error: null };
const screens = new Map();
let shared = null;
const played = new Map();
function frames() {
  for (const [identity, element] of screens) {
    if (!element.videoWidth) continue;
    const canvas = document.createElement('canvas');
    canvas.width = element.videoWidth;
    canvas.height = element.videoHeight;
    canvas.getContext('2d').drawImage(element, 0, 0);
    fetch('/frame?from=' + encodeURIComponent(identity), { method: 'POST', body: canvas.toDataURL('image/png') }).catch(() => undefined);
  }
  state.screens = [...screens].map(([identity, element]) => {
    const total = element.getVideoPlaybackQuality ? element.getVideoPlaybackQuality().totalVideoFrames : 0;
    const fps = total - (played.get(identity) ?? total);
    played.set(identity, total);
    if (identity.endsWith('|camera') && element.videoWidth) log('fps ' + identity + ' ' + fps + ' ' + element.videoWidth + 'x' + element.videoHeight);
    return { identity, width: element.videoWidth, height: element.videoHeight, fps };
  });
}
async function camera(on) {
  const room = globalThis.room;
  if (!room || room.localParticipant.isCameraEnabled === on) return;
  await room.localParticipant.setCameraEnabled(on);
  log(on ? 'camera on' : 'camera off');
  refresh();
}
async function share(on) {
  const room = globalThis.room;
  if (!room) return;
  if (on && !shared && !room.localParticipant.isScreenShareEnabled) {
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const draw = canvas.getContext('2d');
    let tick = 0;
    setInterval(() => {
      tick += 1;
      draw.fillStyle = '#441D65';
      draw.fillRect(0, 0, 1280, 720);
      draw.fillStyle = '#FFFFFF';
      draw.font = 'bold 72px sans-serif';
      draw.fillText('Web screen share', 80, 200);
      draw.font = '48px sans-serif';
      draw.fillText(new Date().toISOString().slice(11, 19) + ' UTC  frame ' + tick, 80, 320);
      draw.fillStyle = '#F5B700';
      draw.fillRect(80 + ((tick * 20) % 1000), 420, 120, 120);
    }, 100);
    const track = canvas.captureStream(10).getVideoTracks()[0];
    try {
      shared = await room.localParticipant.publishTrack(track, { source: LivekitClient.Track.Source.ScreenShare, name: 'screen' });
      state.sharing = true;
      log('sharing a screen');
    } catch (error) {
      log('share failed: ' + String(error).slice(0, 160));
    }
  }
  if (!on && (shared || room.localParticipant.isScreenShareEnabled)) {
    try {
      if (shared) await room.localParticipant.unpublishTrack(shared.track);
      else await room.localParticipant.setScreenShareEnabled(false);
      log('stopped sharing');
    } catch (error) {
      log('stop sharing failed: ' + String(error).slice(0, 160));
    }
    shared = null;
    state.sharing = false;
  }
  refresh();
}
setInterval(() => {
  fetch('/command').then((answer) => answer.json()).then((command) => {
    if (command && command.share !== undefined) share(command.share);
    if (command && command.camera !== undefined) camera(command.camera);
    if (command && command.leave && globalThis.room) globalThis.room.disconnect();
  }).catch(() => undefined);
  frames();
}, 1000);
function log(line) {
  out.textContent += line + '\\n';
  fetch('/log', { method: 'POST', body: String(line) }).catch(() => undefined);
}
function send() { fetch('/state', { method: 'POST', body: JSON.stringify(state) }).catch(() => undefined); }
function ready() { fetch('/ready', { method: 'POST', body: '1' }).catch(() => undefined); }
function refresh() {
  const room = globalThis.room;
  if (!room) return;
  state.participants = [...room.remoteParticipants.values()].map((p) => ({
    identity: p.identity,
    name: p.name,
    mic: p.isMicrophoneEnabled,
    camera: p.isCameraEnabled,
    attributes: { ...(p.attributes || {}) },
    tracks: [...p.trackPublications.values()].map((t) => t.kind + ':' + (t.source || '')),
  }));
  send();
}
async function start(call) {
  try {
    const room = new LivekitClient.Room({ adaptiveStream: false, dynacast: true });
    globalThis.room = room;
    room.on(LivekitClient.RoomEvent.ParticipantConnected, () => { log('participant connected'); refresh(); });
    room.on(LivekitClient.RoomEvent.ParticipantDisconnected, () => { log('participant left'); refresh(); });
    room.on(LivekitClient.RoomEvent.TrackMuted, (publication, participant) => { log('muted ' + publication.kind + ' from ' + (participant && participant.identity)); refresh(); });
    room.on(LivekitClient.RoomEvent.TrackUnmuted, (publication, participant) => { log('unmuted ' + publication.kind + ' from ' + (participant && participant.identity)); refresh(); });
    room.on(LivekitClient.RoomEvent.ParticipantAttributesChanged, (changed, participant) => { log('attributes from ' + (participant && participant.identity) + ' ' + JSON.stringify(changed)); refresh(); });
    room.on(LivekitClient.RoomEvent.TrackSubscribed, (track) => {
      log('subscribed ' + track.kind + ' from ' + (track.participant && track.participant.identity));
      if (track.kind === 'video') {
        const element = track.attach();
        element.muted = true;
        element.style.width = '640px';
        document.body.appendChild(element);
        const camera = track.source !== 'screen_share';
        screens.set((track.participant ? track.participant.identity : 'unknown') + (camera ? '|camera' : ''), element);
        log((camera ? 'camera from ' : 'screen from ') + (track.participant && track.participant.identity));
      }
      if (track.kind === 'audio') {
        const element = track.attach();
        element.autoplay = true;
        element.style.display = 'none';
        document.body.appendChild(element);
        element.play().then(() => { state.audioPlays += 1; send(); }).catch((error) => log('audio blocked: ' + error));
      }
      refresh();
    });
    room.on(LivekitClient.RoomEvent.TrackUnsubscribed, (track) => {
      if (track.source === 'screen_share') {
        const identity = track.participant ? track.participant.identity : 'unknown';
        const element = screens.get(identity);
        if (element) element.remove();
        screens.delete(identity);
        log('screen ended from ' + identity);
      }
      refresh();
    });
    room.on(LivekitClient.RoomEvent.RecordingStatusChanged, (recording) => { state.recording = recording; log('recording ' + recording); send(); });
    room.on(LivekitClient.RoomEvent.ActiveSpeakersChanged, (speakers) => { state.speakers = speakers.map((speaker) => speaker.identity); send(); });
    room.on(LivekitClient.RoomEvent.Disconnected, () => { state.connected = false; log('disconnected'); send(); });
    await room.connect(call.url, call.token);
    state.connected = true;
    state.recording = room.isRecording;
    await room.localParticipant.setMicrophoneEnabled(true);
    if (call.video) await room.localParticipant.setCameraEnabled(true);
    log('connected as ' + room.localParticipant.identity + ' in ' + room.name);
    refresh();
    setInterval(() => {
      const audio = [...room.remoteParticipants.values()]
        .flatMap((p) => [...p.trackPublications.values()])
        .filter((t) => t.kind === 'audio' && t.isSubscribed);
      state.remoteAudio = audio.length;
      send();
    }, 2000);
  } catch (error) {
    state.error = String(error);
    log('failed: ' + error);
  }
  ready();
}
function waitForCall() {
  fetch('/call').then((answer) => answer.json()).then((call) => (call ? start(call) : setTimeout(waitForCall, 500))).catch((error) => { state.error = String(error); log('no call: ' + error); ready(); });
}
waitForCall();
`;

function serve() {
  const peer = peerOf(Number(process.env.CALL_PEER_INDEX ?? 1));
  const cfg = config(peer);
  const { port, statePath } = peer;
  const sessions = { cookie: '', sessionId: 0, state: null, ready: 0, logs: [], room: null, command: {}, ping: null, joining: null, leftCall: false };
  const framesDir = process.env.CALL_PEER_FRAMES ?? '';
  let frameCount = 0;
  if (framesDir) mkdirSync(framesDir, { recursive: true });
  const chromeDir = mkdtempSync(joinPath(tmpdir(), 'kaitech-call-peer-'));
  let chrome = null;
  let finished = false;

  const report = (extra = {}) => ({ ok: true, pid: sessions.pid, port, sessionId: sessions.sessionId, logs: sessions.logs, state: sessions.state, ...extra });

  const leaveCall = async () => {
    if (sessions.ping) clearInterval(sessions.ping);
    sessions.ping = null;
    sessions.command = { leave: true };
    if (!sessions.sessionId || sessions.leftCall) return;
    sessions.leftCall = true;
    await rpc(cfg.origin, '/mail/rtc/channel/leave_call', { channel_id: cfg.channelId, session_id: sessions.sessionId }, sessions.cookie).catch(() => undefined);
  };

  const server = createServer((request, response) => {
    const path = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
    if (request.method === 'POST') {
      let body = '';
      request.on('data', (chunk) => { body += chunk; });
      request.on('end', () => {
        if (path === '/join' || path === '/leave') {
          const note = (line) => sessions.logs.push(new Date().toISOString() + ' ' + line);
          note(path.slice(1) + ' asked');
          const done = (path === '/join' ? join() : leaveCall())
            .then(() => note(path.slice(1) + ' done, session ' + sessions.sessionId))
            .catch((error) => note(path.slice(1) + ' failed: ' + error));
          if (path === '/join') {
            response.statusCode = 202;
            response.end('accepted');
            return;
          }
          done.then(() => response.end('left'));
          return;
        }
        if (path === '/state') {
          try { sessions.state = JSON.parse(body); } catch { sessions.state = null; }
        }
        if (path === '/log') sessions.logs.push(new Date().toISOString() + ' ' + body);
        if (path === '/frame' && framesDir && body.startsWith('data:image/png;base64,')) {
          frameCount += 1;
          writeFileSync(joinPath(framesDir, 'screen-' + String(frameCount).padStart(4, '0') + '.png'), Buffer.from(body.slice(22), 'base64'));
        }
        if (path === '/command') {
          try { sessions.command = JSON.parse(body); } catch { sessions.command = {}; }
        }
        if (path === '/ready') sessions.ready = 1;
        response.end('ok');
      });
      return;
    }
    if (path === '/call') {
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify(sessions.room));
      return;
    }
    if (path === '/state') {
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify(sessions.state));
      return;
    }
    if (path === '/logs') {
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify(sessions.logs));
      return;
    }
    if (path === '/command') {
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify(sessions.command));
      return;
    }
    if (path === '/livekit-client.umd.js') {
      response.setHeader('content-type', 'text/javascript');
      response.end(read(joinPath(process.cwd(), 'node_modules/livekit-client/dist/livekit-client.umd.js')));
      return;
    }
    if (path === '/peer.js') {
      response.setHeader('content-type', 'text/javascript');
      response.end(peerScript);
      return;
    }
    response.setHeader('content-type', 'text/html');
    response.end(page);
  });
  server.listen(port, '127.0.0.1');

  const finish = (payload) => {
    if (finished) return;
    finished = true;
    writeState(statePath, payload);
    setTimeout(() => {
      try { chrome.kill('SIGKILL'); } catch { /* already gone */ }
      try { rmSync(chromeDir, { recursive: true, force: true }); } catch { /* already gone */ }
      server.close();
    }, 300);
  };

  const failed = (error) => finish({ ok: false, pid: sessions.pid, error: String(error), logs: sessions.logs, state: sessions.state });

  const watchConnect = () => {
    const limit = Date.now() + 60_000;
    const timer = setInterval(() => {
      const peerState = sessions.state;
      if (sessions.ready && peerState && peerState.connected) {
        clearInterval(timer);
        if (cfg.holdMs === 0 && !cfg.joinOnCommand) {
          finish(report());
          return;
        }
        writeState(statePath, report());
        return;
      }
      if (sessions.ready && peerState && peerState.error) {
        clearInterval(timer);
        failed(peerState.error);
        return;
      }
      if (Date.now() > limit) {
        clearInterval(timer);
        failed('the peer did not connect in 60s: ' + JSON.stringify(peerState));
      }
    }, 250);
  };

  const join = () => {
    sessions.joining ??= (async () => {
      sessions.room = await joinRoom(cfg, sessions.cookie);
      sessions.sessionId = sessions.room.sessionId;
      sessions.ping = setInterval(() => {
        rpc(cfg.origin, '/discuss/channel/ping', { channel_id: cfg.channelId, rtc_session_id: sessions.sessionId, check_rtc_session_ids: [] }, sessions.cookie).catch(() => undefined);
      }, 20_000);
      watchConnect();
    })();
    return sessions.joining;
  };

  (async () => {
    sessions.pid = process.pid;
    sessions.cookie = await login(cfg);
    if (!cfg.joinOnCommand) {
      await join();
      writeState(statePath, { ok: null, pid: sessions.pid, port, room: sessions.room.url, sessionId: sessions.sessionId });
    }
    const binary = process.env.CHROME_BIN ?? 'google-chrome';
    chrome = spawn(binary, [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--user-data-dir=' + chromeDir,
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
      'http://127.0.0.1:' + port + '/',
    ], { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    chrome.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
    chrome.on('exit', (code) => {
      if (sessions.ready === 0) failed('chrome exited ' + code + ': ' + stderr.slice(-400));
    });
    if (cfg.joinOnCommand) writeState(statePath, report({ waiting: true }));
  })().catch(failed);

  process.on('SIGTERM', () => {
    leaveCall().finally(() => {
      writeState(statePath, report({ left: true }));
      try { process.kill(-process.pid, 'SIGKILL'); } catch { /* the group is gone */ }
    });
  });
}

async function startOne(peer) {
  const previous = readState(peer.statePath);
  if (previous?.pid) throw new Error('peer ' + peer.index + ' is already running as ' + previous.pid);
  writeState(peer.statePath, { ok: null, pid: 0, startedAt: Date.now() });
  const child = spawn(process.execPath, [new URL(import.meta.url).pathname, 'serve'], { detached: true, stdio: 'ignore', env: { ...process.env, CALL_PEER_INDEX: String(peer.index) } });
  child.unref();
  writeState(peer.statePath, { ok: null, pid: child.pid, startedAt: Date.now(), port: peer.port });
  const limit = Date.now() + 90_000;
  while (Date.now() < limit) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    const current = readState(peer.statePath);
    if (current?.pid !== child.pid) continue;
    if (current.ok === true) return current;
    if (current.ok === false) throw new Error('peer ' + peer.index + ': ' + current.error);
  }
  throw new Error('peer ' + peer.index + ' did not report in 90s');
}

async function start() {
  const reports = [];
  for (const peer of peers()) reports.push(await startOne(peer));
  console.log(JSON.stringify(reports, null, 2));
}

async function state() {
  console.log(JSON.stringify(peers().map((peer) => {
    const current = readState(peer.statePath);
    return { peer: peer.index, running: Boolean(current && current.pid), store: current };
  }), null, 2));
}

async function leaveOne(peer) {
  const current = readState(peer.statePath);
  if (!current?.pid) return null;
  try { process.kill(current.pid, 'SIGTERM'); } catch { /* already gone */ }
  const limit = Date.now() + 20_000;
  while (Date.now() < limit) {
    await new Promise((resolve) => setTimeout(resolve, 300));
    const next = readState(peer.statePath);
    if (next?.left || next?.ok === false) return next;
  }
  throw new Error('peer ' + peer.index + ' did not report its leave in 20s');
}

async function leave() {
  const reports = [];
  for (const peer of peers()) reports.push(await leaveOne(peer));
  console.log(JSON.stringify(reports, null, 2));
}

async function stop() {
  for (const peer of peers()) {
    const current = readState(peer.statePath);
    if (current?.pid) {
      try { process.kill(current.pid, 'SIGKILL'); } catch { /* already gone */ }
    }
    rmSync(peer.statePath, { force: true });
  }
}

function runningPeer(index) {
  const peer = peerOf(Number(index ?? 1));
  const current = readState(peer.statePath);
  if (!current?.port) throw new Error('peer ' + peer.index + ' is not running');
  return current;
}

async function screen() {
  const on = process.argv[3] === 'on';
  const current = runningPeer(process.argv[4]);
  await fetch('http://127.0.0.1:' + current.port + '/command', { method: 'POST', body: JSON.stringify({ share: on }) });
  console.log(JSON.stringify({ share: on }));
}

async function live() {
  const current = runningPeer(process.argv[3]);
  const answer = await fetch('http://127.0.0.1:' + current.port + '/state');
  console.log(JSON.stringify(await answer.json(), null, 2));
}

async function logs() {
  console.log(JSON.stringify(await Promise.all(peers().map(async (peer) => {
    const current = readState(peer.statePath);
    if (!current?.port) return { peer: peer.index, logs: null };
    const answer = await fetch('http://127.0.0.1:' + current.port + '/logs');
    return { peer: peer.index, logs: await answer.json() };
  })), null, 2));
}

const actions = { serve, start, state, leave, stop, screen, live, logs };
const run = actions[action];
if (!run) {
  process.stderr.write('usage: call-peer.mjs ' + Object.keys(actions).join('|') + '\n');
  process.exit(2);
}
await run();
