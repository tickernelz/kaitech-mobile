# KaiSpace

KaiSpace is Kaitech's virtual office (rooms, zones, presence) served from its own server, separate from the lab0 Odoo
server. Team accounts open it from the KaiSpace tile in the Work tab. The app signs in to KaiSpace with the lab0
account already on the phone, so there is no second password. Client accounts never see the tile; the Work tab and the
`/kaispace` routes are team-only.

## Signing in once

The code lives in `src/features/kaispace/session.ts`.

1. `POST /kaitech_mobile/kaispace/ticket` on the lab0 server with the device token, like every other
   `/kaitech_mobile` route. lab0 answers `{ ticket, expires_in, base_url }`: a signed ticket valid for 60 seconds and
   the KaiSpace address. A `base_url` that is not `https` is refused before anything is sent to it.
2. `POST <base_url>/api/auth/lab0/exchange` with `{ ticket }`. KaiSpace answers `{ token, user }`, the same shape as
   its email sign-in, and the app keeps the token, the address and `user.accountRole`.

| Answer | Code in the app | What the person sees |
|---|---|---|
| lab0 `403 team_only` | `team_only` | KaiSpace is for team accounts only, no retry |
| lab0 `503 kaispace_not_configured` | `kaispace_not_configured` | KaiSpace is not set up on this server, no retry |
| lab0 `409 login_not_email` | `login_not_email` | the lab0 login is not an email address, so KaiSpace cannot match it; no retry |
| lab0 `401` | `sessionEnded` | the lab0 account is marked expired and its KaiSpace token is dropped |
| KaiSpace `401 invalid_ticket` or `ticket_replayed` | same | could not sign in, with Try again |
| KaiSpace `403 account_inactive` | `account_inactive` | the KaiSpace account is turned off, no retry; the token is dropped |
| KaiSpace `403 seat_limit` | `seat_limit` | no free seat for a new KaiSpace account, no retry |
| KaiSpace `409 email_taken` or `account_linked` | same | the email is in another workspace, or the KaiSpace account is linked to another lab0 user; no retry |
| KaiSpace `422 email_invalid` | `email_invalid` | same text as `login_not_email`, no retry |
| KaiSpace `503 lab0_not_configured` | `kaispace_not_configured` | KaiSpace is not set up, no retry |

The server side of the exchange is documented in the KaiSpace repository (`docs/lab0-sso.md`) and in lab0
(`docs/kaitech_mobile-kaispace.md`).

Two screens asking at the same time share one ticket, because a ticket can be used only once.

## Token storage

The token is stored per lab0 account in `expo-secure-store` under `kaispace.<account id>`
(`WHEN_UNLOCKED_THIS_DEVICE_ONLY`), next to that account's device token, and cached in memory. Switching accounts
switches KaiSpace identity with it.

## Renewing quietly

- The token's `exp` claim is read on the phone; a token with less than five minutes left is replaced with a new ticket
  and exchange before the request goes out.
- A `401`, or a `403` on a read, from KaiSpace gets one new ticket and the same request again. A second refusal is
  shown, never retried in a loop. A request refused with a token that another request already replaced uses the new
  token instead of asking for another ticket, because each exchange starts a new KaiSpace session. A `403` on a write (creating a room as a member) is a real refusal and is not renewed.
- KaiSpace keeps one session per person. When the person signs in on another device, KaiSpace answers
  `401 SESSION_SUPERSEDED`. The 20 second refresh does not take the session back, because that would sign the other
  device out every 20 seconds; the lobby keeps the list it has and shows a banner whose Try again renews here.

## Leaving

Removing or signing out of the lab0 account deletes its KaiSpace token from secure storage and memory
(`onAccountForgotten`; `src/app/_layout.tsx` imports the session module so the listener exists before any KaiSpace
screen was opened). The app does not call KaiSpace's `POST /api/auth/logout`: that route starts a new session for the
person whatever token it is given, so a phone whose session was already taken over would sign the person out of the
other device too. The token left on the server can no longer be used from the phone, and it ends at its own expiry or
at the next sign-in anywhere.

## Lobby

`src/features/kaispace/LobbyScreen.tsx`, route `/kaispace`.

- `GET /api/rooms` lists the rooms of the person's KaiSpace workspace with `playerCount`, the people connected to that
  room now. The list is cached per account like other lists, so it paints at once and is refreshed.
- While the lobby is on screen and the app is in the foreground, the list is refreshed every 20 seconds; it stops when
  another screen covers it, when the app goes to the background, while the phone is offline, and after a refusal that a
  retry cannot change (not a team account, KaiSpace not set up, account turned off), so a refused phone does not ask
  lab0 and KaiSpace for a ticket every 20 seconds.
- Quick join opens the room with the most people online.
- Create room is shown only when KaiSpace says `accountRole` is `admin` (the server refuses everyone else), asks
  for a name of up to 50 characters, and opens the new room.
- Empty, offline, failed and refused states use the shared state view and banners; the text is in
  `src/i18n/locales/en.json` and `id.json` under `kaispace`.

## Room

Route `/kaispace/[slug]` opens the KaiSpace web client itself inside a WebView (`RoomWebScreen`), so the room looks
and behaves exactly like kaispace.io: its canvas, touch controls, meetings, camera, microphone, chat and panels. The
earlier native room (`RoomScreen`, below) stays in the app as the fallback; `roomScreenKind` in
`src/features/kaispace/roomScreen.ts` chooses which one the route shows (`'web'` by default, `'native'` to go back).

### Room in the web client

`src/features/kaispace/RoomWebScreen.tsx` and `src/features/kaispace/web/embed.ts`.

1. The screen gets the KaiSpace session the lobby uses (`kaispaceSession`) and opens
   `<base_url>/login?join=<slug>&embed=mobile` (`/login` is served by the app; `/` on kaispace.io is the marketing site). `injectedJavaScriptBeforeContentLoaded` writes the token to
   `localStorage.vm_token` before the page's own scripts run, so the page starts signed in and never shows its login.
2. `embed=mobile` is a mode of the web client (KaiSpace repository, `docs/mobile-embed.md`): it skips the lobby, the
   login page and the room-name prompt, hides what only makes sense in a browser tab (Logout, Edit Room), and talks to
   the app with `window.ReactNativeWebView.postMessage`.
3. The WebView sits inside a safe area on every edge, so the page needs no insets of its own. The Android keyboard
   resizes the window and the page with it; rotation resizes the page the same way.

| Message from the page | What the app does |
|---|---|
| `ready` | The room is on screen. The Android back button now goes to the page. |
| `left` | The person left the room in the page (Exit Space, or back with no panel open). The app closes the screen. |
| `taken_over` | Another tab or phone of the same account joined. Same screen as the native room, with Use KaiSpace here, which reopens the room with the same token. |
| `session_ended` `superseded` | A newer sign-in elsewhere replaced the token. Same screen; Use KaiSpace here asks lab0 for a new ticket. |
| `session_ended` `expired` | The token is no longer accepted. One new ticket and exchange without asking; a second refusal before the room was ready is shown with Try again. |
| `removed` | An admin removed the person, or the room was deleted. The page's own sentence is shown with Back to rooms. |
| `fatal` | The room does not exist, or the page crashed. Shown with Back to rooms (and Try again for a crash). |

Every ending writes `vm_token` out of the page before the screen changes. Messages without `source:
'kaispace-embed'` or with an unknown shape are ignored.

- Back button: before `ready` it closes the screen. After `ready` the app calls `window.kaispaceEmbed.back()`: an
  open panel closes first, otherwise the person leaves the room and the page answers `left`. The iOS swipe-back
  gesture is off on this screen, because it would leave the room without the page knowing.
- Navigation: only the KaiSpace origin loads as the page; any other `http(s)`, `mailto:` or `tel:` link, and any
  `target=_blank` window (a Lark meeting link, a help page), opens in the system browser. Frames inside the page (the
  YouTube screen, the music bot) load where they are: iOS asks about every frame, Android only about the page, and
  the token is written to the page's frame only.
- Camera and microphone: the page asks with `getUserMedia`. Android shows the system permission dialog for the app
  (`CAMERA`, `RECORD_AUDIO` are already declared) and the WebView grants the page what the app holds, for the
  KaiSpace host only (`mediaCapturePermissionGrantType` `grantIfSameHostElsePrompt`; iOS uses the same usage texts as
  calls).
- Media plays without a tap (`mediaPlaybackRequiresUserAction={false}`), so a meeting's audio starts as soon as the
  page joins it.
- Cookies stay in the page's own WebView store; the app's session cookies are not shared with it.
- The token stays in the WebView's own storage only until the room ends: every ending writes it out before the screen
  changes. If the app is killed inside a room the token stays there until the next room overwrites it; it is a
  KaiSpace token (not the lab0 one), the app data is excluded from backups (`allowBackup: false`), and it expires on
  its own.

### Staying in the room in the background (Android)

While the room is open, `RoomService` in `modules/kaitech-call` runs as a foreground service with a silent
notification ("In <room>", with Leave room), so Android does not freeze the app process when the app goes to the
background or the screen locks. The page keeps its socket, so the person stays online, and meeting audio keeps going
both ways.

- Meeting audio in the background, measured on the Mblu 21 with 0.37.0 in a meeting zone of room `231289` with a
  headless Chromium client playing a 440 Hz tone (ZHA-9494), one run per service type: 30 s in front, then Home, then
  the screen locked.

  | Service type | In the background | Phone hears the other client | Other client hears the phone |
  |---|---|---|---|
  | `microphone` (microphone turned on in front) | 60 s Home, 100 s locked | yes: about 12 KB/s of audio received the whole run, no concealed samples added | yes: the recording stayed `silenced:false` and packets kept arriving at the other client |
  | `dataSync` (microphone never turned on) | 60 s Home, 110 s locked | yes: about 12 KB/s received, 0.2% of samples concealed, the speaker output kept playing | not applicable: the microphone was off |

  The server log showed no `left` line in either run. Turning the microphone on for the first time after the app went
  to the background still does not reach the service (see the microphone type below).
- Picture-in-picture for the room was tried with a local build that calls `enterPictureInPicture` from the room
  screen (`MainActivity` already allows it for calls). It works: the window is 267 by 356 px (152 by 203 CSS px), the
  page stays visible and keeps its audio. It shows the whole web page shrunk, so the sidebar, the toolbar and the
  Sit / Jump button cover most of the map, and it costs as much as the room in front, because the canvas keeps drawing
  at full rate. One 60 s sample each, same room and client: in front 122% of a core for the app and 48% for the
  WebView renderer (1,099 frames), picture-in-picture 128% and 50% (1,102 frames), in the background with the screen
  on 15% and 19% (no frames). The app does not offer picture-in-picture for the room: it would cost about five times
  the background path and needs a small layout in the web client first.

- Chromium freezes a hidden page 60 s after it becomes hidden (the page gets the Page Lifecycle `freeze` event, its
  timers stop, and its socket stops answering the server's pings), so KaiSpace took the avatar out about 85 s later
  (its ping interval of 25 s plus ping timeout of 60 s). Measured on the Mblu 21 through DevTools: `freeze` came
  60.0 s after `visibilitychange` to hidden in two runs, with a Web Lock held or not, and the network, the process
  freezer and the CPU were not the cause (`netpolicy` effective NONE, renderer `oom_score_adj` 201, a wake lock
  changed nothing). While the service runs, it therefore tells the KaiSpace WebView (matched by the room's host only)
  that its window is still visible each time the activity stops (`dispatchWindowVisibilityChanged`, 0.3 s and 1.5 s
  after `onStop`), so the page stays visible to Chromium and keeps its socket: the same phone answered every ping
  for 8 minutes with the screen locked. The service holds no wake lock of its own: Chromium held its own partial wake
  lock (`chromium:PowerSaveBlocker`) for the whole time the room ran in the background.
- Cost of staying online, measured on the Mblu 21 with the screen locked for 30 minutes per variant, the same room
  and nobody else in it (`dumpsys batterystats` after a reset, CPU from `/proc/<pid>/stat`, ZHA-9407 review):

  | Variant | Online after 30 min | CPU, app process | CPU, WebView renderer | Frames drawn | Estimated energy |
  |---|---|---|---|---|---|
  | Room open, with an extra `kaitech:room` wake lock | yes | 97 s | 77 s | 0 | CPU 1.25 mAh, Wi-Fi 0.38 mAh |
  | Room open, no wake lock of the app (shipped) | yes | 95 s | 76 s | 0 | CPU 1.26 mAh, Wi-Fi 0.38 mAh, wake lock 6.23 mAh |
  | App in the background, no room | no room | 0.3 s | none | 0 | 0.01 mAh |

  The extra wake lock changed neither the CPU nor the Wi-Fi energy, because Chromium's own lock was held for the whole
  30 minutes in both room variants; batterystats charged the awake time to the app's wake locks in the second row
  only. Staying in the room costs about 9.5% of one CPU core (about 1.2% of the phone's eight) and, by the
  batterystats model, about 16 mAh an hour, 0.3% of the 4850 mAh battery an hour. The battery level could not show
  it: the phone stayed on USB power (`dumpsys battery unplug` only hides the charger), and read 47% before and after
  every variant.
- The service type follows the microphone. While the page records (the app's own entry in
  `AudioManager.getActiveRecordingConfigurations`, watched with `registerAudioRecordingCallback`) it runs as
  `microphone`, which Android allows without a time limit; otherwise as `dataSync`. The type changes only while the app
  is in front, because Android refuses to start microphone capture for a service from the background. The KaiSpace web
  client keeps its microphone track after a mute, so a person who turned the microphone on once stays on the
  `microphone` type until the room ends.
- A room stays in the background for at most 6 hours at a stretch, counted from the moment the app leaves the screen
  and reset each time it comes back, on every Android version and service type. This is the limit Android 15 and
  later put on `dataSync` services (6 hours in 24, reset when the app comes to the front, `onTimeout`); the service
  applies the same limit itself, so a room on the `microphone` type or on Android 14 and older does not keep the
  page and its socket running for days. When either limit is reached the service stops and tells the room screen,
  which closes the page (its socket ends, so the server takes the avatar out at once, as for any disconnect) and shows
  "You left the room" with Go back in, and a notification "You left <room>" opens the same room when tapped
  (`RoomIntents`, `RoomRuntime`). Android refuses to start a `dataSync` service once the 6 hours are used up; a
  room opened then shows the same "You left the room" at once instead of dropping out 85 s after the app goes to the
  background. For a phone test, `adb shell settings put global kaitech_room_background_limit_ms 60000` shortens the
  service's own limit (at least 1 s, at most 6 hours); delete the setting afterwards.
- The notification opens a room only for the account that was in it, and only through the app's own notifications:
  its intent carries a random token kept in the app's private storage, so another app cannot open a room through
  the launcher.
- Two room screens (a notification opened room A over room B) each keep their own claim on the microphone, and the
  service follows the room in front: closing A stops the service only if it still runs for A, and B starts it again
  when it comes back into view.
- Leave room on the notification closes the room as Back does. Swiping the app away from recent apps stops the
  service (`onTaskRemoved`) and the process with it.
- The room starts the service only while its screen is open, and stops it when the room ends in any way. The app asks
  for notifications (Android 13 and later, so the notification can show) and Bluetooth (`BLUETOOTH_CONNECT`, Android
  12 and later, so the page can use a Bluetooth headset) before the page loads; refusing either still opens the room.
- `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` is not requested: a foreground service is exempt from Doze's network and CPU
  limits for its own process, and the room stayed online for 30 minutes locked without it.

### One microphone

A KaiSpace room and a lab0 call (Calls) cannot hold the microphone at the same time (`src/features/call/exclusive.ts`).
Opening a room during a call asks "End the call?"; staying in the call goes back to the lobby without opening the room.
Starting or answering a call in a room asks "Leave the KaiSpace room?"; leaving closes the page and shows "You left the
room for a call" with Go back in, and staying keeps the room and does not start the call. Nothing ends without that
answer.

Known limits of the web client inside the app:

- iOS has no background service for the room: the page pauses in the background until the app comes back.
- Screen sharing (`getDisplayMedia`) is not available in an Android WebView.
- One sample on the Mblu 21 (90 Hz, room Kaispace konten, alone, walking with the joystick, 8 s by
  `requestAnimationFrame` inside the page): 48-51 frames per second, p50 11 ms, p90 55 ms, so walking shows short
  stalls. Simplify in the room menu (canvas at 1x pixels) gives a steady 30 frames per second (p50 22 ms, p90 33 ms).
  The app process used about 136% CPU of 800% while walking; the page's own JavaScript took under 1 s of 8 s and had
  no long tasks, so the time goes to drawing the canvas in the WebView. Not measured against the native room
  (Zhafron's call: no A/B).

### Measured on the Mblu 21 (ZHA-9410, 0.38.0)

Full UAT pass of the KaiSpace flows in the app, one round per flow, on the Mblu 21 (Android 17, 720x1640):
signing in once and the lobby 30 s, opening a room 76-92 s including the web client's own Join Room and status
prompt, walking to another zone (Meeting Room 3) and raising a hand 299 s with the camera and the people sheet,
two clients in one zone then separated 135 s, a background and lock round 153 s, a network drop, a push opened
from a closed app 5 s after the tap, and a guest link from a browser 105 s including the form.

| What | Measured |
|---|---|
| Frame rate while walking the map | 23-25 fps (SurfaceFlinger presented frames, gap p50 44 ms), 27 fps with Simplify |
| App CPU while walking | 137-139% of one core |
| App memory, walking, room 231289 | PSS 307 MB; WebView sandboxed renderer 290 MB |
| Network drop, 15 s airplane mode | the page shows "Koneksi terputus" and returns to the lobby; OK, then quick join, re-enters; the server carries no ghost avatar afterwards |
| Wi-Fi to mobile data, 20 s | same pop-up; the room does not resume by itself even after the network is back |
| Screen off, 90 s in a room | still online, the avatar stays in the room and the map is intact on return |

The network pop-up is KaiSpace's own client behaviour: an unplanned disconnect stops the socket from reconnecting
and asks the person to rejoin from the lobby, because a silent rejoin loses zone membership (zone music and zone
chat). Inside the app that means two taps after every transient drop.

### Native room (fallback)

`src/features/kaispace/RoomScreen.tsx` is the live room drawn by the app: the map, everyone in it, a
joystick, teleport to a zone, raise hand and the mic and camera flags. The code lives in `src/features/kaispace/room/`.

### Connection

`room/connection.ts` opens one Socket.IO connection per visit to a room (`forceNew`, websocket only), with the
KaiSpace token in the handshake, so it never shares a socket with anything else in the app. On every connect it sends
`room:join` (slug, display name, the avatar from `GET /api/auth/me`, user id), the same four arguments the web client
sends. Leaving the screen sends `room:leave` and closes the socket.

| Situation | What happens |
|---|---|
| Network drop | Socket.IO reconnects on its own and the app joins again; the map stays under a Reconnecting banner. A server that closes the socket itself (a restart) is reconnected by the app. |
| No `room:state` 25 seconds after joining | The room fails with Try again. |
| `room:join_denied` | The reason is shown (`room-full`, `not-found`, `needs-request`, `pending`, `rejected`, `subscription-inactive`) and the socket stops; Try again only where it can help. |
| `session:taken_over` | The same KaiSpace account joined from another phone or browser. The socket stops without reconnecting (reconnecting would take the room back and start a ping-pong) and the screen says so, with Back to rooms and Use KaiSpace here. |
| Handshake refused with `SESSION_SUPERSEDED` | A newer sign-in elsewhere replaced this token. Same screen. Use KaiSpace here first joins with the token it has; only if the server refuses it again does it ask lab0 for a new ticket, because a new KaiSpace session signs the other device out. |
| Handshake refused with `INVALID_TOKEN` | One new ticket and exchange, then the join again; a second refusal is shown. The allowance starts over after each `room:state`, so a token that expires during a long visit is renewed on the next reconnect too. |
| `SESSION_SUPERSEDED` event | Sent before the server closes a socket whose session a newer sign-in replaced. Same screen as `session:taken_over`, without a reconnect attempt first. |
| `player:kicked`, `queue:session_ended`, `GUEST_LINK_REVOKED` | The server removed this socket from the room (an admin, the end of a queue slot, a revoked guest link) without closing it. The socket stops and the screen says who removed the person or which slot ended, with Back to rooms. |

### State and ordering

`room/state.ts` is a reducer over the socket events. `room:state` replaces the player list and the map. Moves for a
person not in the list (before `room:state`, or after `player:left`) are dropped. Each `player:moved` carries the
mover's `seq`; a packet whose `seq` is not above the last one seen for that person is dropped, the rule of the web
client and `server/src/socket/movementSequence.ts`. Sequence memory starts over with each `room:state`, because a
reconnect gives everyone a new socket id. `player:hand_updated`, `player:mic_updated`, `player:camera_updated`,
`access:hold_state`, `recording:active_changed` and `meeting:started`/`meeting:ended` update the same state.

### Walking and teleport

- The joystick drives a frame callback on the UI thread (`room/useWalker.ts`), active only from the first touch of the
  joystick until the stop after release, so a person standing still in the room runs no per-frame work: 184 px per
  second like the web client,
  collision against wall, desk, chair and blocked tiles and the impassable and wall areas (the tile rules of
  `shared/tileCollision.ts`), sliding along a wall. A player the server placed inside a wall can walk out.
- `player:move` goes out at most every 50 ms with a rising `seq` as a volatile packet, and `player:stop` when the
  joystick is released, the same as the web client. The server echoes an accepted stop to everyone and drops a refused
  move or stop without telling the sender. When no echo arrives within 800 ms the app sends `player:teleport_to` with
  its position. The server checks that teleport without the walking rules: on a wall it refuses again without an
  answer, so the phone keeps its own position while the server keeps the last accepted one until the next accepted
  move; at a closed animated door it accepts the position (`server/src/socket/movementHandler.ts`). A server answer to
  the sender for a refused stop would close this gap; it is not in the server today.
  `player:stopped` and `player:teleported` for this player move the avatar to the server's position.
- Tapping a zone on the map, or a zone in the people sheet, sends `player:teleport_to_zone`. The server picks the
  landing tile with its own rules (locked doors, locked zones, access areas) and answers `{ ok, reason }`; a refusal or
  no answer in 3 seconds is shown as a short notice.
- Walking or teleporting into or out of a zone sends `zone:enter`/`zone:exit`, as the web client's zone watcher does;
  after a reconnect the zone is sent again. `zone:locked_denied` is shown as a notice.
- `zone:session_ended` ends a queue slot in a queued zone (the CEO queue). With `nudgeOut` the server leaves the
  walk-out to the client, as the web client does: the app teleports the person to the nearest free tile just outside
  that zone, which sends `zone:exit`, and shows a notice. Without `nudgeOut` (a booking zone) it only shows the notice.
  `force_pull:pulled` (an admin pulled the person) is a notice; the position comes with `player:teleported`.

### Map

`room/RoomMap.tsx` draws the tiles once with react-native-svg (one rectangle per run of equal tiles in a row), plus
furniture footprints and zones with their labels, and never redraws them while people move. The camera follows this
player with a transform on the UI thread. Each `player:moved` of another person updates the room state at once, and
only that person's avatar redraws (`Remote` is memoized on position, name, colour and hand); it slides to the new
position with a 100 ms linear animation, or jumps when Reduce motion is on.

Measured on the Mblu 21 (90 Hz) in an empty room with four headless walkers, about 63 moves per second reaching the
phone, 60 s per run, builds interleaved in one session; a run was dropped when the move rate was off by more than 10%,
a walker failed to start, or it drew fewer than half the median frames (ZHA-9406 round 3). Janky is the share of
frames over the frame deadline in `dumpsys gfxinfo`; the budget for the Mblu 21 is 7%.

| Remote movement | Runs kept | Janky frames, median (range) | p99 frame | CPU of the app |
|---|---|---|---|---|
| Each move applied at once, memoized avatars (shipped) | 6 | 5.6% (1.5-7.8%) | 20 ms | 132% |
| Each move applied at once, no memo (6fdc201) | 5 | 1.7% (1.2-3.0%) | 21 ms | 172% |
| Moves batched every 100 ms | 7 | 10.7% (10.4-10.8%) | 16 ms | 95% |
| Moves sent straight to UI-thread shared values | 5 | 10.7% (1.9-12.6%) | 15 ms | 105% |

Batching moves, or bypassing React with one timing animation per packet on the UI thread, saves CPU but pushes janky
frames over the budget. The shipped path stays inside the budget and uses about 40 points less CPU (out of 800) than
6fdc201 while four people walk nearby, at the cost of about 4 points more janky frames. Standing still in the room
costs about 5.5% CPU with no frames drawn.

### Controls

- Raise hand sends `player:hand`; others see a hand badge on the avatar and in the people sheet, and people near a
  raised hand get `player:hand_alert`, shown as a notice.
- Mic and camera send `player:mic` and `player:camera`, the flags the web client shows on the avatar and in its member
  list. Audio and video for zone meetings come with the meeting task (ZHA-9407). `player:force_muted` (an admin muted
  the person) sets the mic flag off, sends `player:mic`, and shows who did it.
- A guest held in an access area sees a card with Ask to enter (`access:release_request`, answered within 5 seconds)
  and Cancel request; the admin's decision comes back as `access:release_decided`.
- The people sheet lists everyone in the room, this player first and raised hands next, with their zone and mic and
  camera state, then the zones with how many people are in each (tap to teleport). Meeting and record zones come first;
  a zone drawn twice on the same spot (a record area over its private area) is listed and drawn once.
- Room chat (direct messages and channels) is not part of the app.

## Notifications

lab0 pushes KaiSpace events (a zone meeting started, a guest waiting, an invite to a room) with
`data.route = "kaispace/room/<slug>"`, `room_slug`, an optional `zone_id`, and the `db` and `uid` of the
account it is for (lab0 `docs/kaitech_mobile-kaispace.md`). Tapping one goes through the same path as a chat push
(`src/features/chat/ChatRuntime.tsx`), also when the tap started the app:

1. The account comes from `db` and `uid` (`accountForPush`). No account on the phone opens the Chat list; another
   account on the phone is switched to first, and the push is routed once that account is active.
2. `kaispacePushHref` (`src/features/kaispace/links.ts`) turns a room route into `/kaispace/<slug>`, with
   `?zone=<zone_id>` when the zone id is a KaiSpace zone id, so the room opens in that zone (the web client reads
   `zone` once the room state arrives). Any other `kaispace/` route, or a slug that is not a KaiSpace slug, opens the
   lobby.
3. The room screen signs in to KaiSpace as usual: an expired KaiSpace token is renewed with a new lab0 ticket
   without asking, and a refusal (account turned off, KaiSpace not set up, not a team account) shows its own sentence
   with Try again and Back to rooms. A room that no longer exists shows the not-found screen.

## Guest links

A Guest Link made in KaiSpace (`https://kaispace.io/@<workspace>?guest=<token>&zone=<id>`) opens the app's guest
screen when the app is installed, from WhatsApp, a browser or any other app. A guest needs no Kaitech account: the
guest screen sits outside every sign-in and team gate, shows nothing from lab0, and creates no lab0 account.

- The link host is `kaispace.io`, or `KAISPACE_LINK_HOST` at build time. `app.config.ts` adds an Android App Link
  intent filter for `https://<host>` with the path prefix `/@` and `autoVerify`, next to the unchanged lab0
  sign-in callback filter; `https://kaispace.io/.well-known/assetlinks.json` lists `io.kaitech.mobile` (ZHA-9408).
  iOS does not claim the domain yet. Links made on `/login` (outside a workspace) open in the browser.
- `+native-intent.tsx` sends every link on the KaiSpace host to `/guest`. Only a link on exactly that host, over
  https, with a `/@<workspace>` path, one `guest` token of 16 to 128 base64url characters and at most one `zone`
  that is a KaiSpace zone id becomes an invite; anything else shows "This link can't be opened" with Close. The
  invite is held in memory only, so `/guest` reached any other way (a custom-scheme link, for example) has no invite.
- The screen asks for a name (up to 40 characters, as the server keeps) and the invite password, then calls
  `POST /api/guest/join`. Wrong password (401), a link that does not exist or was turned off (404), an expired link
  (410), too many tries (429) and no connection each show their own sentence and keep the form.
- The room is the KaiSpace web client in a WebView (`/login?embed=mobile`, plus `&zone=`), the same component as the
  team room (`web/KaispaceWebView.tsx`). Before the page runs, the app removes `vm_token` and writes the guest
  session to the page's `localStorage`, so the page restores the guest visit; the waiting room, meetings
  (`POST /api/livekit/guest-token`), camera and microphone are the page's own. The join answer's upload cookie reaches
  the WebView through the cookie store the app shares with it on Android, so map assets load. KaiSpace's side of this
  is `docs/mobile-embed.md` (Guests) in the KaiSpace repository.
- The guest token is never written to app storage (SecureStore, kv-store or files): it lives in the screen's
  memory and the WebView's page storage. Every ending (leaving the room, Android back with no panel open, a revoked
  link, an expired visit, a call taking the microphone, a crashed page) first removes the guest keys from the page
  and calls `POST /api/auth/logout` to clear the upload cookie, and waits for the page to confirm before the screen
  changes (at most 1.5 s). If the app is killed inside a guest room, the keys stay in the WebView's private storage
  until the next KaiSpace page replaces them or the token expires (12 hours).
- A guest room asks before taking the microphone from a lab0 call, like the team room. It does not keep running in
  the background: there is no "In <room>" service for a guest.
