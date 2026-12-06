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

`src/features/kaispace/RoomScreen.tsx`, route `/kaispace/[slug]`, reads `GET /api/rooms/:slug`: the room's name, who
made it and how many people are online out of its capacity, refreshed every 20 seconds while on screen. A room that is
gone or belongs to another workspace answers `404` and the screen says so.
