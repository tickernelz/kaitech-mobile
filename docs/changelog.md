# Changelog

Every release of Kaitech Mobile, newest first. Each version has one section, `## X.Y.Z - YYYY-MM-DD` (the day its tag was pushed, UTC), with the groups Added, Changed, Fixed and Known gaps; a group with nothing in it is left out. Every line names its pull request and task. The Release workflow copies the section into the body of the GitHub Release and stops a tag that has no section here. How to cut a release: [Releases](releases.md#cutting-a-release).

## 0.47.1 - 2026-12-14

### Fixed

- The release checks drove the to-do sheet that 0.47.0 replaced, so 0.47.0 stayed a draft: its signed-in rows flow failed on every cell. The rows flow and the Tasks journey now create a personal task with New task, open it, and finish it from the row, the swipe action and the task screen (#400, ZHA-11460).
- Finishing a personal task left its To-Do reminder under Needs action as a second row. A reminder on my personal task, finished or not, now stays folded into that task; a reminder on a team task folds only while the task is still listed, so one left on a finished team task stays under Needs action (#400, ZHA-11460).
- The release checks' clean-up closed only activities, so personal tasks left by earlier runs pushed the new task past the first page. It now finishes the test account's leftover E2E personal tasks too (#400, ZHA-11460).

### Known gaps

- 0.47.0 was never published; this release carries all of its changes (#400, ZHA-11460).

## 0.47.0 - 2026-12-14

### Added

- Tugas lists lab0 project tasks: Mine (assigned to me), I follow and I assigned, 30 rows at a time with the next page loaded at the end of the list, grouped Late, Today, Planned and No due date. A task counts as open until its state is done or cancelled or it sits in a folded stage, as lab0 closes tasks by stage (#399, ZHA-11460).
- A task screen (`/task/<id>`, beside the list on a tablet): assignees, due date, project, creator, stage with a picker, description, comments with a field that posts to the task's followers, and Mark done or Reopen (#399, ZHA-11460).
- New task creates a project task: a personal task through Odoo's To-Do wizard (with its reminder), or a task in a chosen project with an assignee and urgency (#399, ZHA-11460).

### Changed

- The To-Do reminder on one of my own tasks shows on that task's row instead of as a second row; activities on other records (MoM failures, leave, contracts) sit under Needs action at the top of Mine (#399, ZHA-11460).
- The Tasks badge also counts my late open tasks (#399, ZHA-11460).
- I follow and I assigned list project tasks instead of activities (#399, ZHA-11460).

### Fixed

- Tapping a task-assignment push, or a task row in Notifications, opens the task in the app; before, the push opened nothing and the row opened the browser. Pushes and Notifications share one target function, and records without their own screen still open the web (#399, ZHA-11460).

### Known gaps

- The task screen has no checklist (sub-tasks) or attachments; Open on the web covers them (#399, ZHA-11460).
- Groups are built from the pages already loaded: a task whose only due date is a late reminder is ordered after dated tasks by the server and joins Late once its page loads, section counts cover loaded rows while the badge counts all, and Needs action in Notifications knows only the first 30 of my tasks (#399, ZHA-11460).
- When I hold activities on project tasks, the Tugas overview makes one more request to fold them into their tasks: about 12 ms on lab0 plus one round trip (92 ms from the office network); with no such activity it makes none (#399, ZHA-11460).
- Proven on the Mblu 21 with the non-admin account `zha7238_phone` (task list, assignment push tap, Mark done); iOS only through unit tests (#399, ZHA-11460).
- Measured on the Mblu 21 (2 rounds each, v0.46.0 against this build): first visit to Tugas ready in 66 ms against 73 ms, a later visit 116 ms against 23 ms, frame p90 on the first visit 89 ms against 150 ms (#399, ZHA-11460).

## 0.46.0 - 2026-12-11

### Added

- The flow canvas supports pan, pinch (fit to 3x), double tap and two controls, Fit and 100%; the step touch target stays 44 dp at any zoom and the lane legend stays above the canvas (#397, ZHA-10631).
- Phone and web draw one geometry: a `flow_document` layout with `schema: 2` is rendered as served, including wrapped lines, pill/diamond/rect shapes, step numbers, system tags, lane headers and branch label sizes; a payload without the schema keeps the previous measured layout (#397, ZHA-10631).
- The Discovery diagram opens full screen with the same viewport (Fit, 100%, pan, pinch) instead of a horizontal scroll view (#397, ZHA-10631).
- Phone and web now agree on the contract from ZHA-10630: the phone renders the server's `label_at`, `label_w` and `label_h`; a legacy payload with `label_at` alone draws plain text on that baseline, never an undersized chip (#397, ZHA-10631).

### Changed

- Decisions are diamonds and start/end are pills on the phone canvas and in the chat flow card, matching the web (#397, ZHA-10631).
- Text is measured from the real Plus Jakarta Sans advance table (`scripts/font-metrics.mjs`) instead of a 0.58 x font-size estimate; a box shrinks the font to 11 and grows instead of clipping a word (#397, ZHA-10631).
- Arrow tips stop at the drawn box edge and follow the last segment's direction; branch labels sit on the served baseline with a surface chip only when the server sends a label width (#397, ZHA-10631).

### Fixed

- The flow canvas had never shown a diagram wider than the viewport: the transformed view is now the diagram-sized view, so Fit shows the whole flow and 100% can pan to both edges (#397, ZHA-10631).
- Legacy edges that carry only `points` (no `from`/`to`) were dropped and drew no arrows; they are drawn again (#397, ZHA-10631).
- Switching between Ringkas, Detail and Swimlane refits the viewport instead of keeping the previous scale (#397, ZHA-10631).

### Known gaps

- The client approval screen (`/flow-approval/<id>`) was not captured on the phone in this release: the test programme has no client approver in its sign-off matrix; it uses the same canvas as the team flow screen (#397, ZHA-10631).
- At Fit a wide flow's 13 px text renders at 7-8 px; pinch and 100% are the way to read it (#397, ZHA-10631).
- lab0 still serves the geometry before `schema: 2` (ZHA-10630 not deployed), so schema-2 rendering is covered by unit tests and the schema-1 fallback by the phone capture (#397, ZHA-10631).
- The reference screens are unchanged: the flow screens and the Discovery diagram block are not among them (#397, ZHA-10631).

## 0.45.0 - 2026-12-08

### Added

- Kerja > Files and data has a Flow tile that opens `/program/flows`: the flows of every Programme the server lets the account read, grouped by Programme, each opening under its own Programme. New and Import stay on a single Programme's list, since both need one. Programme > Flow is unchanged (#394, ZHA-9722).
- Ask KaiBot on the flow reader (footer) and the flow editor (header): it opens that Programme's KaiBot chat with a draft naming the flow's code, title and id, so KaiBot's flow tools and flow cards work on that flow; a card applied there shows up in the open editor through the existing `flow.changed` channel. No new server route (#394, ZHA-9722).
- Phone flows `.maestro/local/flow-door-ask.yaml` and `flow-door-apply.yaml` ([E2E](e2e.md)) (#394, ZHA-9722).

### Known gaps

- A KaiBot flow change takes 2-6 minutes on lab0: the server's flow tool prompt never names the `op` key, so KaiBot retries refused proposals before a card appears. Reported on ZHA-9721 (server side) (#394, ZHA-9722).
- The reference screens are unchanged: Kerja shows one more tile and the flow screens one more button (#394, ZHA-9722).

## 0.44.0 - 2026-12-08

### Added

- A client approver locks a process flow from the phone: Home of a client account lists "Flows waiting for your approval" from `GET /kaitech_mobile/flow/awaiting` (unlocked flows whose sign-off matrix names that account's profile as the client signer), and a row opens `/flow-approval/<id>`, a read-only flow screen (steps as a list first, the canvas one tap away, no edit, unlock, versions or share) with a Lock button. Lock shows the signer name and role the server names and today's date, then calls the existing lock; already locked, permission removed, flow changed and flow gone each get their own notice, and a dropped network keeps the sheet open. The route opens only for client accounts (`ClientOnly`); `/program/*` stays team-only. An empty or failed list shows nothing and leaves the rest of Home as it was (#391, ZHA-9698).
- Phone flows `.maestro/local/flow-approval.yaml` and `flow-approval-none.yaml` for the approver journey and its negative check ([E2E](e2e.md)) (#391, ZHA-9698).

### Changed

- The team flow screen reloads the flow after a lock answered "changed meanwhile" or "already locked", as its notice already said; its step sheet, step list and lock sheet now live in `src/features/flow/FlowView.tsx`, shared with the approver screen (#391, ZHA-9698).

### Known gaps

- Opening a flow still fetches its document twice (the kept-across-launches reload of `useResource`), on the team and the approver screen alike (#391, ZHA-9698).
- Client Home makes one more request (`GET /flow/awaiting`, 12-37 ms on lab0) in parallel with `GET /client/home` (28-64 ms) (#391, ZHA-9698).
- The reference screens are unchanged: they show the team account, whose Home has no approver section (#391, ZHA-9698).

## 0.43.1 - 2026-12-08

### Fixed

- The emoji, sticker and GIF panel no longer covers the base of the message field and the mic: it opens 8 dp below the composer row, runs edge to edge of the screen instead of 6 dp past the left edge and 4 dp short of the right, and starts with a full-width 1 px line so it reads as its own surface. The 8 dp sits inside the panel height, so switching between the keyboard and the panel still does not move the row (#392, ZHA-9702).

### Known gaps

- The reference screens are unchanged: the thread screen is taken with the panel closed, and a closed panel looks the same as in 0.43.0 (#392, ZHA-9702).

## 0.43.0 - 2026-12-07

### Added

- The Release workflow builds the Google Play App Bundle next to the APKs: job `android aab (google play)` (`.github/actions/build-android-aab`) compiles all four ABIs, signs with the release keystore and checks the certificate against `.github/android-release-cert.sha256`, scans the bundled JS with gitleaks, and attaches `kaitech-<build>-<sha>.aab` to the GitHub Release with its checksum; a debug-key AAB stops the draft and the unpacked AAB is scanned again from the draft ([Google Play](play-store.md), [CI: Release](ci.md#release)) (#387, no ZHA task).
- [Google Play](play-store.md): what Play Console needs before the first upload, the Play App Signing choice (upload today's keystore so the certificate and `assetlinks.json` stay unchanged), the developer account, App content and Data safety answers, the sensitive permission declarations per service, the store listing, and the first internal-testing release (#387, no ZHA task).
- The privacy policy of the app is published at `https://kaitech.io/privacy/mobile` (English and Indonesian on one page, not in the site menu) and recorded in [Google Play](play-store.md) (#388, no ZHA task).

### Changed

- The Android build no longer declares `READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO` and `READ_MEDIA_VISUAL_USER_SELECTED`: the `expo-media-library` plugin runs with `granularPermissions: []` and `android.blockedPermissions` removes the three from the merged manifest. The app never reads the gallery (media is picked through the system photo picker) and the chat media viewer's Save button writes through MediaStore, which needs no read permission on Android 10 and newer; Google Play refuses these permissions unless broad gallery access is the app's core purpose (#389, no ZHA task).

### Known gaps

- The reference screens are unchanged: nothing in this release changes how a screen looks (#387, #388, #389).
- The Save button of the chat media viewer has not been tried on a physical phone with a build that lacks the `READ_MEDIA_*` permissions (Android 13 and newer, and Android 10 to 12); the native code path says it needs none (#389, no ZHA task).
- There is no Google Play developer account yet: the AAB is built but not uploaded, and uploading from CI is not built; the first upload is manual from the GitHub Release ([Google Play](play-store.md)) (#387, no ZHA task).
- The draft GitHub Release still waits for the iOS job: a tag whose `ios ipa (unsigned)` job is cancelled gets no release page and no AAB on it (#387, no ZHA task).

## 0.42.1 - 2026-12-07

### Added

- `scripts/e2e-scale.mjs` checks the main screens at font scale 1.0 to 2.0 and small, default and large display size on a device, and restores the phone's settings afterwards ([E2E: Font and display scale](e2e.md#font-and-display-scale)) (#385, ZHA-9548).

### Fixed

- The app stays whole at a large phone font or display size: segment, swipe action and field labels take a second line instead of an ellipsis, unread and tab badges grow with their number instead of clipping it, and on Home the attendance card puts its button under the status at the largest fonts so the status and shift read whole (#385, ZHA-9548).
- Home section links and the task check are full 48 dp touch targets (#385, ZHA-9548).

### Known gaps

- The reference screens are unchanged: they are taken at the default font and display size, where nothing moved. The Chat list reference screens were retaken from v0.42.0 and show the KaiBot fox (#384, ZHA-9480).
- `scripts/e2e-scale.mjs` checks the 48 dp touch target rule through each control's 48 dp reach: a control under 24 dp fails, and one under 48 dp fails only when its reach runs into another small control (#385, ZHA-9548).

## 0.42.0 - 2026-12-07

### Changed

- KaiBot has its own face, Kai the lilac fox, instead of the Kaitech K mark: in its rows of the Chat list, the new-chat directory, the speaker line of a Discovery KaiBot conversation and the head of a KaiBot task card. An empty Discovery KaiBot conversation shows the full mascot instead of the sparkle icon. The K mark stays the app's own mark in the top bar, the tablet rail and sign-in (#377, ZHA-9480).

### Known gaps

- The Chat list reference screens still show the K mark on the KaiBot row; they are retaken from the published 0.42.0 APK after this release (ZHA-9480).
- Inside the KaiBot chat itself the header stays text only, as before (ZHA-9480).

## 0.41.1 - 2026-12-07

### Fixed

- Work keeps Check-in and Time off for team accounts when the server refuses or cannot be reached, instead of hiding them. An account whose employee record is missing or archived opens either screen, its history and My requests and reads that HR must link it, with no Try again, instead of the last day the phone kept; a server without the HR module still hides both (#380, ZHA-9615).

### Known gaps

- The reference screens are unchanged: Check-in and Time off look different only for an account without an employee. The Thread reference screens were retaken from v0.40.0 (#381, ZHA-9497).

## 0.41.0 - 2026-12-07

### Changed

- Beranda gathers meeting recordings that failed to process into one notice above Due soon; it opens Tasks, can be hidden, and comes back only for a new failure. Due soon no longer lists failed recordings (#376, ZHA-9547).

### Fixed

- Approvals keeps Menunggu, Saya ajukan and Selesai whole on a small phone at a large font: each segment keeps its label width and the row scrolls when they do not fit, like the meeting tabs (#376, ZHA-9547).
- My contracts reads in one language: the note on who can see contracts, under an empty list and under the rows, comes from the app in its language, not from the server in the Odoo account's language (#376, ZHA-9547).
- Indonesian strings that were still English: the KLIPY search box, Task in cards and actions, three user capabilities and the client Interview group (#376, ZHA-9547).

### Known gaps

- The reference screens are unchanged: Home looks different only while a recording has failed, and Approvals and My contracts have no reference picture (#376, ZHA-9547).
- The last task card in Tasks already ended 29 px above New task when scrolled to the end on the Mblu 21, so the report of the button covering it was not reproduced and nothing changed there (#376, ZHA-9547).

## 0.40.0 - 2026-12-07

### Changed

- The chat message bar is laid out like WhatsApp: a smiley inside the field opens emoji, stickers and GIFs on the tab used last and turns into the keyboard button while the panel is open; a camera inside the field takes a photo or video (hold it for the gallery) and folds away while you type; one round button outside the field is the microphone while the field is empty and Send once there is text or a file. Holding Send opens send later. The add sheet no longer lists emoji, stickers and GIFs (#373, ZHA-9497).

### Known gaps

- The chat composer no longer follows the Kaitim design frame (add, field, mic); Zhafron chose the WhatsApp layout on 7 December 2026, recorded in [Design deviations](design/figcraft-deviations.md) item 4 (#373, ZHA-9497).
- Typing a first letter or clearing the field drops about half a frame more than 0.39.0 on the Mblu 21 (17.6% against 14.9% janky frames, p90 equal at 15 ms) (#373, ZHA-9497).

## 0.39.0 - 2026-12-07

### Fixed

- Choosing another camera or microphone in a KaiSpace room now switches to it. Before, the new device was asked for while the old one was still open (Android allows one camera at a time), the refusal was never reported, and the old device was remembered instead, so picking the back camera kept the front one; inside a meeting zone the picker did nothing at all. A refused device now falls back to the device that was running and says so (KaiSpace client, server-side; no app code changed, ZHA-9410).
- A tooltip no longer stays on screen after its button is tapped on a phone, where it used to sit over the device menu until another part of the screen was touched (KaiSpace client, server-side; no app code changed, ZHA-9410).

### Changed

- The KaiSpace UAT numbers are in docs/kaispace.md: 23-25 fps walking the map with 137-139% of one CPU core and 307 MB app memory on the Mblu 21, 27 fps with Simplify, and 90 s with the screen off still online. No app code changed (ZHA-9410).

### Known gaps

- Every network drop longer than about 10 s, including switching from Wi-Fi to mobile data, ends the room with KaiSpace's own "Koneksi terputus" pop-up and needs two taps to re-enter from the lobby, even when the network is back. KaiSpace stops the socket from reconnecting on purpose, because a silent rejoin loses zone membership (ZHA-9410).

## 0.38.0 - 2026-12-07

### Added

- Tapping a KaiSpace notification (a meeting started in your zone, a guest waiting, an invite to a room) opens that room, in the meeting zone when the notification names one, also when the app was closed. A notification for another account on the phone switches to that account first. On the Mblu 21 the room opened 7 s after the tap from a closed app (#371, ZHA-9409).
- A KaiSpace guest link (`https://kaispace.io/@<workspace>?guest=...`) opens in the app, from WhatsApp, a browser or any app: a guest screen asks for a name and the invite password and opens the room as a guest, in the zone the link names. A guest needs no Kaitech account, sees nothing from lab0 and gets no lab0 account; the guest's sign-in is removed when the visit ends. Links on any other address never reach this screen (#371, ZHA-9409).

### Changed

- A thread is back to adding older messages and taking the visible messages while it still moves after a fling, as before 0.30.2: across 15 paired fling checks the change made frames worse in 3, better in 2 and equal in 10, and the phone's frame cost was the same, while it delayed older rows, translations and cards until the list stopped (#297, ZHA-8245).
- Meeting audio in a KaiSpace room keeps going both ways while the app is in the background or the screen is locked, measured on the Mblu 21 with 0.37.0; the measurements are in docs/kaispace.md. This replaces the 0.37.0 note that it was not measured. No app code changed (#372, ZHA-9494).

### Known gaps

- Guest links open in the app on Android only; on iOS they still open in the browser (#371, ZHA-9409).
- A guest room does not stay open in the background (#371, ZHA-9409).

## 0.37.0 - 2026-12-07

### Added

- A KaiSpace room stays open when the app goes to the background or the screen locks: the person stays online. A silent notification "In <room>" shows while it runs, with Leave room. On the Mblu 21 the room stayed online for 30 minutes locked in each measured run and 23 minutes in a longer one; staying in the room costs about 9.5% of one CPU core, about 16 mAh an hour by Android's battery estimate (#367, ZHA-9407).
- After 6 hours away from the screen, the limit Android 15 sets for this kind of background work, the app leaves the room cleanly (the avatar leaves the map at once), says "You left the room" with Go back in, and a notification opens the same room again when tapped (#367, ZHA-9407).
- A call and a KaiSpace room ask before taking the microphone from each other: starting or answering a call in a room asks to leave the room, and opening a room during a call asks to end the call; nothing ends without that answer (#367, ZHA-9407).

### Fixed

- Switch camera in a call now turns to the back camera. It used a method the camera track does not have, so the call stayed on the front camera while the button claimed the back one; the phone's camera log shows the front camera, then the back one after the tap (#367, ZHA-9407).
- A Bluetooth headset can be chosen for a call on Android 12 and later: the app now declares and asks for the Bluetooth permission (#367, ZHA-9407).
- Opening a starred message from Search on a tablet opens the conversation instead of staying on Search (#339, ZHA-8245).

### Known gaps

- Meeting audio while the app is in the background was not measured; only presence was (#367, ZHA-9407).
- The room keeps running in the background only on Android; on iOS it still pauses until the app comes back (#367, ZHA-9407).
- The microphone type of the background service can only be taken while the app is in front, so turning the microphone on for the first time after the app went to the background keeps the room on the time-limited type (#367, ZHA-9407).
- Screen sharing from the room is still not available inside the app on Android, and walking in the room on the Mblu 21 still draws 48 to 51 frames per second (#364, ZHA-9482).

## 0.36.1 - 2026-12-06

### Changed

- Opening a KaiSpace room from the lobby now shows the KaiSpace web client itself inside the app, so the room looks and works exactly like kaispace.io: its map, touch joystick, zones, people, raise hand, chat, meetings, microphone and camera. The app signs the page in with the account already on the phone; leaving, a session taken over by another phone or browser, being removed by an admin and a room that no longer exists end with the same screens as before, and Android back closes an open panel before it leaves the room. Links to other sites open in the browser. The app's own drawing of the room stays in the app as a fallback (#364, ZHA-9482).

### Fixed

- Switching tabs no longer shows one frame of the bare background without the top bar: the tab you leave stays drawn under the one fading in until the fade ends. With Reduce Motion the switch is instant as before. Warm switches on the Mblu 21 draw the same share of janky frames, with the 90th percentile frame about 5 ms longer while both tabs are drawn (#363, ZHA-9481).
- Android back in chat info closes the instructions editor, its history and the Coworker name editor first instead of the whole screen, and asks before throwing away unsaved instructions (#363, ZHA-9481).
- Android back inside a project folder in Files returns to the folder list; Files closes only from the list (#363, ZHA-9481).
- A screen opened over another one takes Android back for itself: a PDF opened from a Files folder, a call answered over chat info, the permissions step after setup, and a chat opened over a MoM import run or the emoji panel or the attach sheet no longer need a second back (#363, ZHA-9481).

### Known gaps

- The reference screens are unchanged; this release changes behaviour, not how any screen looks (#363, ZHA-9481). The Room is drawn by KaiSpace and has no reference picture yet (#364, ZHA-9482).
- When the app goes to the background, the room's microphone, meeting audio and presence pause until the app comes back (#364, ZHA-9482).
- Screen sharing from the room is not available inside the app on Android (#364, ZHA-9482).
- Walking in the room on the Mblu 21 draws 48 to 51 frames per second with short stalls; Simplify in the room menu gives a steady 30 (#364, ZHA-9482).

## 0.36.0 - 2026-12-06

### Added

- The KaiSpace Room is live: opening a room from the lobby shows the room map with everyone in it, a joystick to walk (with the same walls and speed as the web), tap a zone or pick it in the people sheet to teleport there with the server's rules, raise and lower a hand, and the mic and camera flags others see. The people sheet lists everyone with their zone and mic and camera state, then the zones. Each room visit has its own KaiSpace connection that reconnects on a network drop; a refused join, a session opened on another phone or browser, being removed by an admin, an ended queue slot and a revoked guest link each end the room with a clear message. A guest held in an access area can ask an admin to enter (#357, ZHA-9406).

### Known gaps

- Mic and camera only set the flags the web shows; zone meeting audio and video come with ZHA-9407. Room chat is not in the app (#357, ZHA-9406).
- When the server refuses a move into a wall it does not tell the phone, so the phone can show its avatar a little past where the server keeps it until the next accepted move (#357, ZHA-9406).
- With four people walking nearby the room uses about 132% CPU of 800% with 5.6% janky frames on the Mblu 21, against 172% and 1.7% for the first version of the Room screen; the numbers are in docs/kaispace.md (#357, ZHA-9406).
- The reference screens are unchanged; the Room is a new screen and has no reference picture yet (#357, ZHA-9406).

## 0.35.0 - 2026-12-06

### Changed

- The lab0 assistant is called KaiBot everywhere in the app, in English and Indonesian: the Discovery ask bar and thread, chat info bot settings, tickets, the work bar, search, meetings, task suggestions, the email automation note and Android message notifications (#360, ZHA-9467).
- Chat shows one KaiBot, as the design draws it. On a server with KaiBot, the KaiBot chat (or the row that starts it) is the only bot entry: the Programme assistant row and a direct chat with the former house bot leave the Chat list, its Unread and Mentions counts, the Chat tab badge and Home's recent chats; that chat still opens from its notification, Search and Archived, and the Programme assistant stays on Home and the Programme screens. On a server without KaiBot the Programme assistant row is named KaiBot. New conversation lists one KaiBot as well (#360, ZHA-9467).
- The Tugas segments (Mine, I follow, I assigned) size to their labels, so "Saya tugaskan" is no longer cut at 360 dp; the email connection texts and the KaiBot subtitle say Kaitech instead of Kaitim (#359, ZHA-9465).

### Fixed

- A new message or location sent at the bottom of a chat no longer ends up under the composer on Android: the scroll to the end is sent again once the taller list is drawn (#355, ZHA-9296).
- VoiceOver reaches the footer buttons of every sheet on iOS, such as Send link in the forgot-password sheet (#350, ZHA-9429).

### Known gaps

- Names the server sends (the bot's chat name and message author) say Coworker until the lab0 rename (ZHA-9468) is installed (#360, ZHA-9467).
- KaiBot was checked on the Mblu 21 and by unit tests and CI; not on an iPhone (#360, ZHA-9467).

## 0.34.0 - 2026-12-06

### Added

- Tablet layouts for iPad and Android tablets, following the 17 tablet frames of the design: one side rail on both platforms with the K mark, Record, labelled tabs and your avatar, also beside every Work module; in landscape a list beside its detail for Chat, Tasks and tickets, Approvals, Email, Files and MoM; Home with a side column for today's agenda, uploads and recent chats; Attendance with the punch button beside Today and this week; Calendar as a month grid beside the day; contract signing with the clauses beside the signature pad; Work groups side by side; and sign-in and Connect email as a centred card. Turning the tablet keeps the list where it was and opens the chosen item on its own screen in portrait. Phones are unchanged (#353, ZHA-9256).

### Changed

- E2E: the Android cold start gate launches every sample from Settings after the emulator settles, so the same build no longer reads 1001 to 2687 ms; the baseline is 890 ms and the limit 1780 ms. No app code changed (#354, ZHA-9433).

### Known gaps

- The tablet layouts were checked on the Mblu 21 at 1280x800 and 800x1280 (screen size and density set with adb) and by unit tests; there is no physical tablet, and iOS tablets are checked by the shared code, unit tests and CI only, not on an iPad (#353, ZHA-9256).
- Some panel header actions in the design have no server support yet and are left out: archive and delete in Email, share on a task. The Files preview shows size, location and uploader; who it is shared with and its public link are not available from the server (#353, ZHA-9256).
- A portrait tablet keeps one column beside the rail; the design draws only Home for portrait (#353, ZHA-9256).

## 0.33.0 - 2026-12-06

First published release with the changes of 0.32.0, which was tagged but never published.

### Added

- KaiSpace in the Work tab for team accounts: one sign-in through the lab0 account, the lobby with every room and who is online now (refreshed every 20 seconds while on screen), quick join, creating a room for KaiSpace admins, and the room's details, drawn with the KaiSpace glyphs (#344, ZHA-9405).
- Attendance and time off for team accounts whose server runs kaitech_hr: an attendance card at the top of Home, check in and out after a location check against the office radius and a face photo, a correction with a reason when outside the radius or without GPS (withdrawable), attendance history by month, and time off requests with type and remaining days, a substitute checked for clashes, the approvers named before sending, attachments, and a list of my requests that can cancel. `/absen` in the composer opens Attendance (#340, #351, ZHA-9248).

### Changed

- E2E: the email sign-in flows scroll to the QR button, submit, error and fields, which sit below the fold on a landscape phone since #334; v0.32.0's install check failed there (#348, ZHA-9403).
- E2E: cells that never sign in also hold lab0 against deploys, so a deploy no longer answers their sign-in form with 502 (#349, ZHA-9428).
- Tests: the flow editor tests wait for each render, so a loaded CI runner no longer fails them at random (#347, ZHA-9414).

### Fixed

- A screen left with Back while it was still waiting for the server no longer opens, replaces or closes another screen when the answer arrives (person, contract signing, email account, flows, MoM, records, search, new table row, attendance and time off) (#340, ZHA-9248).
- Work tab tiles no longer split a word at large font sizes ("Persetujua/n" at 130%): a label breaks only between words, at most two lines, and shrinks back toward its normal size when a word does not fit (#345, ZHA-9414).
- VoiceOver reaches the buttons at the bottom of a sheet, such as Send link in Reset your password; before, the whole sheet read as one element (#350, ZHA-9429).
- Signing out or removing an account deletes everything that account left on the phone, even when the screen that keeps it was never opened since the app started: email drafts and the chosen mailbox, Discovery drafts, the Tasks mode, recent emoji and skin tones, the last emoji panel tab, voice note speed and played marks, voice note drafts, wallpapers picked from the phone and exported tables (#338, ZHA-9381).

### Known gaps

- v0.32.0 was never published (its GitHub Release stayed a draft, run 47597072599), so sign-in with email, two-factor and QR, Approvals, Email, Files, Calendar and Tables, and Contracts reach people for the first time in 0.33.0 (ZHA-9403).
- None of the six modules (sign-in with email, two-factor and QR; Attendance and time off; Approvals; Email; Files, Calendar and Tables; Contracts) has been tested on an iOS device; iOS has only the unsigned IPA built in CI (ZHA-7277).
- The face photo check runs on Android only and refuses a frame with almost no person in it; it does not recognise faces, and iOS sends the photo without it. HR and the direct manager review the photos (#340, ZHA-9248).
- The reference screens still show v0.31.0; they are refreshed from this release's APK on the Mblu 21 (ZHA-9403).
- The room screen shows the room's details only; walking the 2D room, zones and meetings come with ZHA-9406 (#344, ZHA-9405).

## 0.32.0 - 2026-12-06

Not published: Release run 47597072599 built and checked every asset, but its install check failed on both phone landscape cells (`welcome.yaml` and `sign-in-form.yaml` did not scroll to the sign-in buttons), so its GitHub Release stayed a draft. These changes first ship in 0.33.0.

### Added

- Sign-in with work email and password, a two-factor or backup code with "trust this phone for 30 days", a forgot password sheet, pairing a phone by QR or typed code, and a permissions screen after setup. "Use another server" keeps browser sign-in for other servers, and "Sign in again" falls back to it when a server has no email sign-in (#334, ZHA-9247).
- Approvals in Work > Attendance: one inbox (Waiting, My requests, Done) and a detail screen that approves, or rejects with a reason. Home's "Waiting for you" lists approvals that wait on the reader first, and the Work tile carries the waiting count (#332, ZHA-9249).
- Email in Work: connect a mailbox, sync, inbox, thread, write and reply. A retried send never goes out twice, drafts stay on the phone per account, and the Email tile shows the unread count (#335, ZHA-9251).
- Files, Calendar and Tables in Work: files under Mine, Shared and Team with upload, open, change access and share to a chat; a week strip and agenda with RSVP, new events, and Record on Discovery meetings; tables as list, kanban, calendar week and gallery with a new row form. Search gains a Files filter for team accounts, and `/base` in the composer pastes a table row link (#336, ZHA-9250).
- Electronic contracts in Work > Attendance > Contracts: read with search, ask for a revision, consent, finger signature and a 6-digit emailed code; the signed result with its audit sheet and PDF (#337, ZHA-9252).
- KaiSpace glyphs in the in-house icon set, each with line and fill variants: `kaispace`, `room`, `doorLocked`, `zoneMeeting`, `zoneRecord`, `zoneAccess`, `raiseHand`, `teleport`, `joystick` (#343, ZHA-9403).

### Changed

- The Android APK grows by about 7.5 MB (+12.1%, x86_64): the QR scanner of `expo-camera` ships the ML Kit barcode model. Accepted by Zhafron on 5 December 2026 (#334, ZHA-9247).
- The performance gate's Android JS bundle baseline is 8,818,040 bytes after the contracts screens; main's E2E build had stopped on it since #337 (#342, ZHA-9252).

### Fixed

- A chat thread stays at the bottom through its own scroll to the end, so a new poll, or a vote that makes a row taller, is followed instead of staying under the composer (#341, ZHA-9296).

### Known gaps

- Search with the Files filter: file results arrive after the other results, because parallel requests from one phone retry each other on the server's device row (#336, ZHA-9250).
- Signing a contract on lab0 stops at the emailed code: lab0 has no outgoing mail server (#337, ZHA-9252).
- No screen uses the KaiSpace glyphs yet; the KaiSpace screens follow in ZHA-9405 (#343, ZHA-9403).

## 0.31.0 - 2026-12-05

### Added

- The Kaitech Teduh theme from the Kaitim Android design and a four-tab shell: Home, Chat, Tasks and Work on a flat bar; Discovery and MoM open from Work. Colours, type scale, radius and the 48 dp touch target come from the design file through `scripts/figcraft.mjs` (#293, ZHA-9236).
- The Work tab: modules grouped in cards, a Recordings tile with the count of uploads still running and a Documents tile for the last programme; the MoM list, the recordings list, minutes detail, comparing a proposed minutes version with the current text, and shared document and table readers (#296, ZHA-9245).
- Home for team members (today's meetings, what waits on you, due soon, a Record button), Notifications from the Odoo inbox, the Tasks tab with a Tasks and Tickets switch, and Search (#299, ZHA-9244).
- The Chat list as the design draws it, slash commands in the composer (/task, /poll, /location, /urgent, /quick) and the message actions sheet (#300, ZHA-9243).
- KaiBot in the Chat list and its chat, with a card under each reply to create the task it prepared. It stays hidden until the server turns KaiBot on (#302, ZHA-9243).
- Settings as the design draws it: the profile, this phone with its status, Upload only over Wi-Fi, recording quality (32, 64 or 128 kbps) and the theme; uploads that wait for Wi-Fi start again when the phone is back on Wi-Fi and the app returns, without tapping Try again. A Notifications settings page sets where Odoo notifications arrive and when channel messages notify you (#329, ZHA-9246).
- Elements that now have server data: "Followed by me" and Coworker suggestions on Tasks, the "Needs action" and "Info" filters on Notifications, the programme chip and "Try again" on Recordings, /doc to paste a document link into a chat, and "Save to Documents" in the message actions (#331, ZHA-9343).

### Changed

- Every screen is rebuilt to the Kaitim Android design with solid surfaces; the glass and blur effects are gone. The per-screen specification is generated from the design file (#304, #305, ZHA-9313).
- Top bars, the tab bar and shared controls (#306), Home, Work, Tasks and list rows (#307), Chat list rows (#308), message bubbles (#309), the thread bar and plain chat background (#312), Search (#313), Notifications (#314), the status bar colour of pushed screens (#315), the MoM list, meeting items, transcript, recordings list, live recording and recording setup (#316 to #321), offline notes (#322), bottom sheets (#324), slash commands and message actions (#325), the Coworker thread, decision card and KaiBot card (#326), the table and document readers (#327) and the Home loading skeleton (#328) follow the design (ZHA-9313).
- Four of Zhafron's design decisions: the dark danger colour is the design's, the Direct chip and the Starred card leave the Chat list (Starred opens from Search for team accounts), the morning-summary card moves to Settings, Notifications, and the Late/Today/Upcoming chips leave Tasks (#310, ZHA-9313).
- The chat composer is add, field and mic as in the design; emoji, stickers, GIF and camera moved into the add sheet, and Send replaces the mic while there is text (#311, ZHA-9313).
- The remaining screens follow the design: chat info, calls, person profile, Archive, media and PDF viewers, location, and the rest of Programme and MoM (#330, ZHA-9255).
- Every deviation from the design is listed with its reason and how to reverse it in [Deviations from the Kaitim Android design](design/figcraft-deviations.md) (#323, ZHA-9313).
- The Android E2E fling check gates on the median of three recordings per build instead of one (#303, ZHA-9298).

### Fixed

- A poll or location just sent at the bottom of a chat no longer stays under the floating composer: the thread scrolls to the new end when the list grows at the bottom (#301, ZHA-9296).
- A closed chat row no longer keeps its swipe buttons, so a tap on it opens the row instead of an action hidden behind it (#298, ZHA-9297).

### Known gaps

- Checked by tests and CI; not yet tested on a device: Home, Chat list and thread, the composer, Tasks, Work, MoM, live recording, the Coworker thread, Search, Notifications, bottom sheets and the offline notes. They run on the Mblu 21 against the published APK before this pre-release becomes a regular release (ZHA-9319).
- Tested on the Mblu 21 before the release, with this release's JavaScript on versionCode 1704: Settings, Upload only over Wi-Fi, recording quality, notification settings, /doc and Save to Documents, the composer's edge taps and emoji panel, and the transcript editor's "Changed" filter (#298, #329, #331, ZHA-9319). Not tested there for lack of test data: Coworker suggestions, the Notifications filters (they show only when the inbox has items), "Try again" on a failed recording, and the muted and pinned labels in the Chat list. Removing this phone was not run, because it signs the phone out (ZHA-9319).
- The hint after a short tap on the mic is cut at "Tahan untuk merekam, lepas untuk" on a 720 px phone at the default font size (ZHA-9319).
- A direct conversation opened from a person's profile while it is not in the loaded chat list shows no name in the thread bar and reads "Channel" under it (#330, ZHA-9319).
- The Settings tab of chat info shows for members without the right to change it, and then shows an access error (#330, ZHA-9255).
- Two Android E2E chat flows still look for controls the redesign moved: the Starred shortcut in the Chat list (#310) and the location screen's close button (#330), so the chat cells of the E2E workflow fail at those steps on `main` (ZHA-9342).
- Some screens keep app features the Kaitim design does not draw, and a few design elements are not built because the server has no data for them yet; every case, its reason and how to reverse it is listed in [Deviations from the Kaitim Android design](design/figcraft-deviations.md) (#323, ZHA-9313).
- Not built yet for lack of server data: Approve and View on notifications (#314, ZHA-9313). Waiting on their screens: the Files search filter and /base (ZHA-9250) and /absen (ZHA-9248) (#331, ZHA-9343).
- Sign-in still uses the app's earlier layout; email, password, 2FA, linking a phone by QR and the first permissions screen are rebuilt in the next release (ZHA-9247). Settings follows the design except the rows listed on the deviations page; its "Email account" row waits for an email feature (#329, ZHA-9246).

The reference screens are replaced and Home, Tasks and Work are added: Home, Chat list, Thread, Tasks, Work, Discovery, MoM and Settings, light and dark, taken on the Mblu 21 with this release's JavaScript.

## 0.30.2 - 2026-12-04

### Added

- 41 glyphs drawn to the Kaitech icon spec for the redesigned tabs and module screens. No screen uses them yet (#292, ZHA-9254).
- 15 more glyphs the redesign screens need, drawn to the same spec: Wi-Fi off, unplugged, empty and ticked checkbox, add, info, warning, vertical more, sort, undo, quote, chat help, new document, table document and PDF. No screen uses them yet (#294, ZHA-9254).

### Changed

- The Android E2E fling check compares a pull request with the last nightly build of `main`, recorded in the same cell on the same emulator, instead of with an absolute zero: the CI emulator's frame pacing varies more between jobs than between builds. The nightly run keeps the absolute zero as its alarm (#285, ZHA-8245, ZHA-9065).
- The 0.30.0 section of this changelog names #288 for the flow form spacing, which it had folded into the #284 line (#289, ZHA-9223).

### Fixed

- A thread no longer adds older messages or recomputes which messages are on screen while it still moves after a fling. Older rows join, and the visible messages are taken, once the list stops, including when Android starts the momentum of a fling and never reports its end: the thread then settles 2 s after the momentum began (#285, ZHA-8245).

### Known gaps

- A fast fling through a long thread can still show part of the list empty for a moment on a slow device; this release does not change that. In twelve paired fling checks on the CI phone emulator, this build drew frames at least half empty in one cell (2 frames) and the nightly build in another (1 frame); the other ten had none in either (#285, ZHA-8245).

The reference screens are unchanged: the thread picture shows no fling, and the new glyphs are on no screen yet.

## 0.30.1 - 2026-12-04

### Fixed

- A step's lane is picked from a list in the flow editor: the Lane row of the step sheet shows the current lane and opens every lane with its role. With five or six lanes the lane chips ran off the screen, so moving a step back to an earlier lane meant swiping the chip row sideways. On the Mblu 21, AR 3.2.2-1 (Penagihan Piutang Usaha Captive) was rebuilt by hand with five lanes and seventeen steps, each step in its lane, in 715 s (#290, ZHA-8995).

### Known gaps

- The exported PDF of that flow has no arrows between the steps (the rebuild added no links) and draws a Start lane the reference page does not have (#290, ZHA-8995).

The reference screens are unchanged: the flow screens open from Programme sections, which the reference set does not include.

## 0.30.0 - 2026-12-04

### Added

- Flow cards in the Coworker chat, the phone side of the lab0 flow chat cards. When the Coworker proposes a new flow, a change, an import, a lock or a PDF export, its reply shows one card instead of raw data: the flow's name, status, version and counts, the Coworker's own sentence, the changes it proposes, and a preview of the lanes with numbered steps that zooms with a pinch or a double tap. The buttons are the ones the server allows (Apply or Import, Apply to the latest version, Lock version N, Undo or Unlock, Not now) and each one acts on lab0 and redraws the card from its answer; Change sends your words back to the Coworker, Open the flow opens the flow screen, and Share PDF hands the A3 export to the Android share sheet. A refused press, a version conflict, an empty flow, a card you may not read and a server that cannot be reached each say what happened in place. On the Mblu 21, through the Coworker chat, a new flow was applied (112 s), a change applied and undone (121 s), an export shared (97 s), a PDF sent to the Coworker imported into a flow of 2 lanes and 9 steps (99 s, the press itself 20 s), and a lock card shown to an account that is not an approver (109 s) (#284, ZHA-9150).

### Changed

- The Coworker input on the phone is the chat composer's floating glass capsule, not a bordered box in a strip: the same 52 dp height, radius, inset, control gap, attach button inside and send button outside, drawn from one shared shell in `features/chat/ui/composer/Shell.tsx` (#284, ZHA-9150).
- The step sheet puts 12 dp between its fields and between its footer buttons instead of packing them (#284, ZHA-9204).
- Flow forms elsewhere on the phone no longer pack their controls: the lock sheet puts 12 dp between its three fields, the empty editor's bar puts 12 dp between its hint and Add step, and the type and system chips wrap instead of being cut at the right edge of a 360 dp screen. A test walks the render tree of the flow screens and fails when two form controls sit closer than 12 dp or a field misses its 16 dp page padding (#288, ZHA-9204).

### Fixed

- The Import button of an import card shared its test id with the list of source files above it, so a tap that looked up the button by id landed on the list and nothing reached the server. The list has its own id now (#284, ZHA-9150).

### Known gaps

- Locking from a lock card has not run on a phone with an approver account; the phone's account is not an approver of the test flow, so the card named the approvers and offered only Not now (#284, ZHA-9150).

The reference screens are unchanged: the Coworker conversation is not one of them, and the chat composer the Thread picture shows keeps the same height, radius, inset and buttons.

## 0.29.2 - 2026-12-04

### Added

- The flow editor on the phone edits lanes: a Lanes button in the editor header opens a sheet that adds a lane with its name and role after the last one, renames a lane, and removes an empty one; every change can be undone. A flow created on the phone had only the Start lane before, so the swimlane flows of the reference PDFs could not be drawn by hand. On the Mblu 21, TD-01 was rebuilt by hand with three lanes and eight steps in 384 s (#286, ZHA-8995).

### Fixed

- A step field typed and then left without tapping another field now saves: hiding the keyboard with Back, closing the step sheet or opening another step kept the text on the phone and never sent it to the server. A field also no longer carries its unsaved text into the next step. On the Mblu 21 the text, menu path and explanation of a new step all reached the server (#286, ZHA-8995).
- Two quick edits no longer collide: saves, undo and redo run one after another, each on the version the server last answered, so the second edit is not refused as a conflict (#286, ZHA-8995).

### Known gaps

- The exported PDF draws only lanes that hold steps, and keeps the menu-path separator as typed (`>`), where the reference PDFs use `›` (#286, ZHA-8995).
- A successful lock by a client approver, opening a flow of 30 or more steps in under a second, and rebuilding AR 3.2.2-1 by hand are not checked on a phone yet (#286, ZHA-8995).
- The gaps listed under 0.29.0 still hold.

The reference screens are unchanged: the flow screens open from Programme sections, which the reference set does not include.

## 0.29.1 - 2026-12-04

### Fixed

- Linking two flow steps from the phone saves again. 0.29.0 sent the link kind `branch`, which lab0 does not accept (it keeps `flow`, `yes`, `no` and `exception`), so every Ya or Tidak link failed. The link dialog now offers Next, Ya and Tidak and sends the server's kinds; a kind the phone does not know reads as a plain next link. On the Mblu 21 the link-and-undo journey passed in 81 s, and a 34-step flow opened and panned (#282, ZHA-8995).
- The flow list no longer reads "Locked by ... on" under a flow that was unlocked: the approver line shows only while the flow is locked, without a date when the server has none (#282, ZHA-8995).

### Known gaps

- Opening a flow of 30 or more steps is not timed: screen recording and Android's frame statistics read nothing on the flow screen of the Mblu 21 (#282, ZHA-8995).
- The gaps listed under 0.29.0 still hold.

The reference screens are unchanged: the flow screens open from Programme sections, which the reference set does not include.

## 0.29.0 - 2026-12-04

### Added

- Process flows per stream on the phone, against the same lab0 contract as the web editor (`/kaitech_mobile/flow/*`): the flow list per Programme and stream, a reader with pinch zoom, pan and the executive, detail and swimlane levels, a step list and a step sheet with system, menu path and explanation, and a touch editor that adds, edits, moves, links (Ya/Tidak branches and links to other flows) and deletes steps, with undo and redo through the server's version check and conflicts shown per field. Approvers lock a flow with name, role and date, an admin unlocks it into a new version, and the version history opens read-only. A flow PDF exports to the Android share sheet, and a PDF or photo imports into a server draft (one request holds 25 MB, waits up to 200 s and reads up to eight pages). Another person's change and a new or imported flow appear without a reload through the shared chat socket. On the Mblu 21 the read, edit, 20-step undo with redo, export and import journeys passed (51, 68, 246, 46 and 72 s) (#277, ZHA-8995).

### Known gaps

- A successful lock by a client approver has not run on a phone yet; the refusal shown to an account that is not an approver has (#277, ZHA-8995).
- Two people editing the same flow at once has not been recorded on a device; it is covered by unit tests only (#277, ZHA-8995).
- Opening a flow of 30 or more steps in under a second is not measured: lab0 had no flow that large when this was tested (#277, ZHA-8995).
- Redrawing TD-01 and AR 3.2.2-1 by hand in the phone editor and comparing the exported PDF with the reference PDFs is not done yet (#277, ZHA-8995).
- Importing a 23.4 MB PDF raised the app's memory from about 210 MB to a 471.5 MB peak, because the file travels as base64 inside JSON (#277, ZHA-8995).
- Checked on Android (Mblu 21) only; iOS is not checked on a device (#277, ZHA-8995).

The reference screens are unchanged: the flow screens open from Programme sections, which the reference set does not include.

## 0.28.0 - 2026-12-03

### Changed

- Users (Settings) follows lab0's three roles: external, internal and admin, where admin is Odoo's Administrator and holds Odoo Settings and every key. The superadmin role, its filter and the "only a superadmin" messages are gone; an admin may change any role the server allows, another admin's included, and an option the server does not offer stays visible and disabled. The phone flow ran on the Mblu 21 with this branch's JS on the installed 0.26.1 build (#275, ZHA-8975).

The reference screens are unchanged.

## 0.27.1 - 2026-12-03

### Fixed

- A running recording capsule no longer covers the last chat bubble or the last row of a scrolling screen: the capsule publishes its measured height and bottom offset, and the chat thread, chat list, MoM home, MoM records, both activity lists, Discovery home, client home, chat info, Search, Users and Screen add the same bottom room, so the last item scrolls above the capsule plus 12 dp. On a thread the capsule follows the composer overlap; on pushed screens it sits above the safe area instead of tab-bar height (#279, ZHA-9025).

### Known gaps

- Checked on Android (Mblu 21) only; iOS is not checked on a device (#279, ZHA-9025).
- The capsule still floats over the middle of a list while scrolling; only the last item is guaranteed to scroll clear of it (#279, ZHA-9025).

The reference screens are unchanged: they are taken with no recording running.

## 0.27.0 - 2026-12-03

### Added

- A recording that is still running shows a floating capsule on every screen except the recorder itself: the red dot, the meeting title and the running time, and one tap brings the recorder back. It sits above the tab bar and clears the message field, the new chat button, the navigation rail and the undo bar, steps aside while the keyboard is up, and reads the clock once a second. Android picture-in-picture is video-only, so this is its in-app equivalent; the recording itself keeps running in the background as before (#274, ZHA-8956).

### Fixed

- A new poll or location sent at the bottom of a chat shows whole above the message field. Android can report the taller list in a scroll event before the list reports its new size; a bubble taller than 200 dp then took the chat off the bottom, the list stopped following, and the bubble stayed under the message field until you scrolled. A scroll event in which only the list grew no longer does that, and the CI E2E step that scrolled the location bubble into the middle before tapping it is gone. Scrolling did not get slower: in the fling check of the CI chat cells, run on a local API 35 phone emulator, the median of 3 rounds was 94.0 % janky frames against 96.3 % on 0.26.1, a 90th percentile frame of 125 ms against 129 ms and a 99th of 150 ms on both (#273, ZHA-8836).

### Known gaps

- The wrong order of events was seen only on the slow CI emulator (runs 46692006536 and 46807912397); five local emulator runs, one of them on two CPU cores, never produced it, so the fix is proven there by the unit test and the CI chat cells without the scroll step which passed in four cells of run 47016262258. The same journey ran on the Mblu 21 with the branch bundle: 88 steps, none failed (#273, ZHA-8836).
- Checked on Android only; iOS is not checked on a device (#273, ZHA-8836; #274, ZHA-8956).
- Pause and stop stay on the recorder screen; the capsule only pauses and stops nothing (#274, ZHA-8956).

The reference screens are unchanged: they are taken with no recording running.

## 0.26.1 - 2026-12-02

### Fixed

- The message field no longer opens behind the keyboard. The keyboard padding was sized from where the view stood at its last layout; when the status bar appeared after that, the padding fell short by the status bar's height and the top row of keys covered the field. The view now reads its position on screen when the keyboard starts to open, and goes back to its layout position if the window is resized while the keyboard is open (rotation, split screen). On the CI phone emulator the field stayed under the keyboard in 15 of 220 thread openings before and 0 of 80 after; on the Mblu 21, 30 keyboard openings per round showed no added jank (#241, ZHA-8245).
- The message row stays still when the emoji, sticker and GIF panel replaces the keyboard and when the keyboard comes back. It rose 8 dp each time; on the Mblu 21 it now moves 0 dp both ways (#241, ZHA-8245).
- A quick tap on the microphone that lifts before the press is drawn no longer leaves the recorder running; before, the next hold failed with "The microphone couldn't start" (#241, ZHA-8245).
- A chat whose messages do not fill the screen shows its older messages instead of an empty band above the newest few (#241, ZHA-8245).

### Known gaps

- Checked on Android (CI emulator API 35 and Mblu 21) only; iOS is not checked on a device.
- A fast fling through a long thread can still show part of the list empty for up to about a second on a slow device. 0.26.1 moves to FlashList 2.3.3, whose fix for blank rows in fast scrolling did not remove it: in the fling check on the CI phone emulator, frames at least half empty were 2 with FlashList 2.3.2 at a 113 ms median frame, 0 with 2.3.3 at 85 ms and 10 with 2.3.3 at 121 ms, so how often it shows follows how fast the device draws rather than the FlashList version (#241, ZHA-8245).
- The newest bubble that grows after it appears, such as a poll showing its results or a location loading its map, can still slide under the message field until you scroll (ZHA-8836).

The reference screens are unchanged: the thread picture shows no keyboard, no panel and no fling.

## 0.26.0 - 2026-12-01

### Added

- A thread follows new messages like WhatsApp. At the bottom, a new message glides the list down to it; when more messages arrive within 300 ms of each other the list goes straight down without the glide. Reading further up, nothing moves, and a 44 dp button above the message field shows how many new messages from others arrived since you left the bottom, with an @ when one mentions you; one tap goes to the newest message. Reading the chat on another device lowers that count (#256, ZHA-8353).
- A chat that opens with unread messages above the first screen opens at a "New messages" line on the first of them (#256, ZHA-8353).

### Fixed

- A chat is marked read only while you are at its bottom. Before, every message that arrived marked the chat read on the server even while you were reading further up, so the unread counter on other devices dropped to zero (#256, ZHA-8353).

### Known gaps

- Following the bottom costs a little more than not moving at all: on the Mblu 21, with 10 messages in one second at the bottom, janky frames were 37.0 % against 35.7 % on 0.25.3 (median of 6 bursts), and the 99th percentile frame time 32 ms against 36 ms (#256, ZHA-8353).
- Checked on Android (Mblu 21) only; iOS is not checked on a device.

The reference screens are unchanged: the thread picture opens at the bottom of a direct chat with nothing unread, so neither the button nor the line shows.

## 0.25.3 - 2026-12-01

### Fixed

- Attachments stay inside their bubble. In a group, the bubble of someone else sits beside their photo and has less room than a card's own width, so a PDF, document, photo, video, GIF, location, poll, voice note or call recording ran past its right edge (on the Mblu 21 by 18 dp, on a 360 dp phone by 59 dp). Each card now keeps its width but narrows to the bubble, and photos, videos and GIFs keep their shape. Measured on the Mblu 21 in light, dark, 130% system font and a 360 dp screen: every card sits 13 dp from both bubble edges (#265, ZHA-8452).
- The first page of a PDF that the web app previewed shows whole. That preview is a square of the top of the page, and the card cut its left and right sides, so a title such as "ZHA-8452 PDF" read "HA-8452 PDF". It is now drawn square at the card's full width from the first frame, so the message does not shift when it loads (#265, ZHA-8452).

### Known gaps

- Checked on Android (Mblu 21) only; iOS is not checked on a device.

The reference screens are unchanged: the thread picture is a direct chat, where cards already fit and the PDFs have no web preview.

## 0.25.2 - 2026-12-01

### Fixed

- A sheet of choices puts a destructive choice last, set apart by a line, after the plain ones and before Cancel. In a member's actions in Chat info that order is now Send a message, Make or Take admin, Make owner, then Remove from group in red, the same as the web menu; before, Remove came first with the same weight as the rest. The Coworker's reply mode lists Off last, and the live-location durations read 15 min, 1 h, 8 h (#264, ZHA-8450).
- The quick action in Chat info reads "Mute notifications" ("Bisukan notifikasi") instead of "Mute", so it is not mistaken for the Coworker's own mute in Settings (#264, ZHA-8450).
- At a large system font Chat info keeps every label whole: the quick actions wrap into two columns and the tabs sit in a row that scrolls when it does not fit, each still 48 dp tall. On the Mblu 21 at the largest font (2.0) every control measures 48 dp or more, the two header icons included through their touch area (#264, ZHA-8450).
- TalkBack reads the chat header as one button, "<name>, chat info" ("<nama>, info chat"), and reads your own row in Members with its badge ("..., Owner, You"); before, that row was a disabled control TalkBack skipped. Rows that have no action no longer light up when pressed (#264, ZHA-8450).

### Known gaps

- Large system font and TalkBack were checked on Android (Mblu 21) only; iOS is not checked on a device.

The reference screens are unchanged: none shows Chat info or a sheet of choices, and the thread header only changed what TalkBack reads.

## 0.25.1 - 2026-12-01

### Fixed

- The remove button on a file in the caption strip, above the message field, now takes a tap anywhere in a 48 dp square around its 28 dp circle. Before, the strip cut off the extra touch area, so on the Mblu 21 only about 28 by 35 dp answered and a tap just beside the circle opened the caption of that file instead; the files in the strip now sit 14 dp apart instead of 8 to make room (#266, ZHA-8448).

### Changed

- The release tests wait until Android has verified the sign-in link domain before the signed-in flows start (#263, ZHA-8444).

The reference screens are unchanged: none of them shows the caption strip.

## 0.25.0 - 2026-11-30

### Added

- Chat info, as in WhatsApp. A tap on the photo or the name at the top of a group, thread or direct chat opens one full screen with the photo, name, member count, description and quick actions (Call, Find in chat, Copy link, Mute), and three tabs. Members lists everyone with Owner and Admin badges, server search and 50 at a time; an owner or admin can make or take admin, hand over ownership and remove people from there, as the server allows. Media gathers the photos and videos, documents, links and audio of the chat with their counts and month headers, three photos to a row. Settings holds the extra instructions the Coworker keeps to in this chat, with who changed them and a history to restore from, the Coworker's name, when it answers, who may call it and a temporary mute, then notifications, starred messages, groups in common and leaving. A direct chat has no roles: both people may change its Coworker settings. A thread shows whether it follows its group's Coworker settings or has its own. The screen keeps the last info it loaded for each account, shows it offline with a warning and hides the actions until the connection is back. When someone calls the Coworker while it is off or muted, the chat shows who turned it off, with Turn on for those allowed. Recorded on the Mblu 21: the screen draws its first frame 50 to 97 ms after the tap and is ready in 411 to 502 ms (median of 5, a 191-member and a 2-member group); scrolling a thread, janky frames 2.3% against 4.0% on 0.24.7, opening one 13.6% against 12.3% (3 alternating rounds) (#251, ZHA-8321).

### Fixed

- A photo whose file is empty on the server shows its format and name in Chat info instead of the server's grey camera picture (#251, ZHA-8321).

### Known gaps

- Chat info was checked on Android only; iOS and a large system font are not checked on a device yet.

The reference screens are unchanged: the thread header looks the same until it is pressed, and Chat info is a new screen.

## 0.24.7 - 2026-11-30

### Added

- A long message folds, as in WhatsApp. Text longer than 13 lines (8 for a file caption, at most half the screen, at least six lines, and only when four or more lines would hide) stops at the end of a whole line with "Read more" ("Baca selengkapnya") on its own line under it; a tap opens the rest in place without moving the lines you were reading, and "Show less" ("Lebih sedikit") folds it again and brings the start of the message back on screen. The open state is kept per message until you sign out. Copy always takes the whole text, and jumping to a message from search, a quote or a link opens it. TalkBack reads the whole message and offers the fold as an action with its expanded state; under Reduce Motion the newly shown lines appear without fading. Recorded on the Mblu 21 against 0.24.5 in alternating rounds: opening a thread, janky frames 9.9% against 10.2% and p99 77 to 150 ms against 150 ms; scrolling a thread, 6.6% against 7.1% (#259, ZHA-8351, ZHA-8434).

### Known gaps

- The Coworker screen of Discovery does not fold long replies yet.

The reference screens are unchanged: the thread they show holds no message long enough to fold.

## 0.24.6 - 2026-11-30

### Changed

- Several files sent at once with captions of their own now arrive as separate bubbles, in strip order, instead of one bubble: a file with its own caption stands alone, neighbouring files without one stay together as one gallery, and the words typed in the message field go as a message right after the files. Mentions and the reply ride the first bubble only, so a mention or `@everyone` notifies each person once. The bubbles show at once with their own state; one Try again sends a refused send again without posting anything twice, and a file whose upload fails is sent on its own later without holding back the others. Files without captions, or all with the same caption, still go as one message as before. Recorded on the Mblu 21, alternating 0.24.5 and this build over 5 rounds, from the tap on Send until the last bubble shows: 5 files 2.34 to 2.18 s, 10 files 3.83 to 4.34 s, the cost of posting ten bubbles instead of one message; a receiving phone gets 2 notifications for 3 captioned files instead of 6 when they were sent one by one (#258, ZHA-8348, ZHA-8433).

### Fixed

- A message that had been sent could come back as waiting and be sent again, when the phone was saving the conversation at the same moment; the second send was refused and the bubble stayed marked as not sent. Saving to the phone now happens one write at a time (#258, ZHA-8433).

The reference screens are unchanged: the thread they show holds only text.

## 0.24.5 - 2026-11-30

### Changed

- A received video in a chat bubble now shows the still the server drew when the video was stored, instead of the phone streaming the video to grab its first frame. A 20 MB MP4 no longer sits as a black tile while it decodes, and opening a chat with videos no longer reads them over the network. While the still loads the tile shows the file's kind, extension and name with a small spinner; a video without a still keeps that mark. Recorded on the Mblu 21 on a chat with three videos (20 MB, 28 KB, 20 MB), alternating 0.24.4 and this build: bytes read on first open 30.4 to 34.4 MB (7 requests) down to 27,836 B (3 stills), first frame 5.4 s (all frames 8.8 s) down to 3.7 to 4.5 s with all three at once (#255, ZHA-8338).

### Known gaps

- The badge on a received video shows its file size, not its length, unless an earlier version of the app on that phone already measured it: the server does not send a video's length yet.

The reference screens are unchanged: the thread they show holds only text.

## 0.24.4 - 2026-11-30

### Changed

- Opening MoM from the bottom bar no longer pauses for about half a second when the app has been open for a while. MoM is prepared in the background after launch, and it used to lay out its whole meeting list while hidden, so the first frame after the tap had to draw every row at once. It now keeps the first rows until you open it and adds the rest right after, and refreshing a screen you switch to waits until that screen is on display. Recorded on the Mblu 21, 12 s after launch (4 rounds): tap to first frame 473 to 214 ms, MoM ready 542 to 351 ms, a return visit to MoM ready 443 to 295 ms (#252, ZHA-8290).

The reference screens are unchanged: they show screens after loading.

## 0.24.3 - 2026-11-30

### Fixed

- No attachment tile stays blank any more. Photos picked for sending showed empty tiles in the caption strip and the one-file chip since 0.24.0, because the app handed the image view a path it could not open; they now show the picture. A video shows its first frame before sending too, every tile shows a spinner while the picture or frame is being prepared, and a file that cannot be drawn (a document, an archive, an unknown type, or a picture or frame that fails) shows its kind icon, its extension and its name. The same fallback applies in the conversation: a picture that fails to load shows that mark with a tap to try again, a video shows it with its length until its frame is ready, and a PDF whose first page fails keeps its card without an empty page. Recorded on the Mblu 21 with ten file types (JPG, PNG, small and 20 MB MP4, PDF, DOCX, XLSX, TXT, ZIP and an unknown type): every tile showed a picture, a frame or a format mark, and thread scrolling stayed level with 0.24.2 (janky frames 5.9% against 7.2%, p99 38.7 ms against 40.7 ms, three alternating rounds) (#249, ZHA-8315).

The reference screens are unchanged: they show no staged files or failed attachments.

## 0.24.2 - 2026-11-30

### Changed

- Switching between the bottom-bar tabs no longer pauses. Opening MoM froze the screen for about 3 s the first time and about 1 s after that, because every tab opened so far was drawn again on each switch and MoM built its whole meeting list at once. Now a switch redraws only the tab it leaves and the one it opens, the highlight moves as soon as you tap, and the tabs you can see are prepared in the background a few seconds after the app opens, so even the first visit shows content at once. A refresh that brings back the same answer no longer redraws the screen or rewrites the copy kept on the phone. Recorded on the Mblu 21 (median of 3 rounds, tap to first frame): MoM first visit 3104 to 178 ms, MoM return visit 1164 to 149 ms, Discovery return visit ready 824 to 319 ms. The cost is 22 to 36 MB more memory while the app is open (#245, ZHA-8290).

### Fixed

- A screen opened right after the app prepared it in the background now loads its data again behind the copy it shows. In 0.24.1 a Coworker conversation started on the web a moment after launch stayed missing from the Conversations list for up to 30 s, which failed that build's release checks, so 0.24.1 was never published. Recorded on the Mblu 21 against 0.24.0: the time until a tab is ready is unchanged, and a first visit to MoM makes one extra request to the server (#248, ZHA-8290).

The reference screens are unchanged: they show screens after loading.

## 0.24.1 - 2026-11-30

Not published: its release checks failed on the Conversations list. Its changes ship in 0.24.2.

## 0.24.0 - 2026-11-30

### Added

- Several files sent at once can each carry their own caption, as in WhatsApp. With two or more photos, videos or documents picked, the composer shows them as a strip of tiles; tap a tile to write that file's caption, and the message field becomes the caption for all of them. In the conversation each caption sits under its own file, and the photo viewer shows it over the picture. Captions wait in the offline queue with their files and go out with them when the connection returns. One file works as before. Needs lab0 with `kaitech_chat` 19.0.1.39.0 or later; older servers keep the message and drop the per-file captions. Recorded on the Mblu 21: two photos with a caption on one, sent online and again in airplane mode, reached lab0 once each with their captions (#244, ZHA-8286).

The reference screens are unchanged: they show no staged files.

## 0.23.4 - 2026-11-30

### Fixed

- The tail of a chat bubble with an outline (messages from other people, a failed send) now continues the bubble's own border into one shape. Before, the tail sat one border width inside the bubble, so its outline ran as a second line just above the bubble's bottom edge and met the left side with a step. Recorded on the Mblu 21 in light and dark: the tail edge was two pixel rows above the bubble border and now lies on the same rows; your own bubbles, which have no outline, are unchanged. The web chat draws no tail and was not affected (#242, ZHA-8271).

The reference screens are unchanged at their size: the tail moves by one border width.

## 0.23.3 - 2026-11-29

### Fixed

- A screen that failed with "Server can't be reached" while the phone was offline now loads again on its own once the connection returns, instead of waiting for a tap on Try again. Only failed screens that are open reload, each once; screens that already show their data are left alone, and an answer the server refused (no access, not found) is not retried. Recorded on the Mblu 21: the error on a decision card and on a finding cleared within 5 s of turning airplane mode off, where 0.23.2 still showed it after 40 s; lab0 received one request per failed screen, 5 on reconnect from the card against 4 before (#239, ZHA-8257).
- Turning Remove animations on or off while the app runs now takes effect at once; before, animated parts kept the setting the app started with until a restart. Recorded on the Mblu 21: with the setting turned on mid-session the offline banner moved over 11 of 13 frames in 0.23.2 and now appears in 1; turned off again it opens over 13 frames instead of 1 (#239, ZHA-8257).
- The Android rows end-to-end flow lets the chat header settle before it long-presses a row; the app itself is unchanged by this (#238, ZHA-8252).

The reference screens are unchanged: they show screens after loading.

## 0.23.2 - 2026-11-29

### Fixed

- Discovery, MoM, Activity and the client Home no longer jump from the loading spinner or an error straight to the content: the content fades in, and each loading, error, offline and empty state fades in too. Content the phone already holds when the screen opens shows at once. The connection banner on these screens grows and shrinks instead of appearing and vanishing in one frame. Recorded on the Mblu 21: switching programme in Discovery fades the new panel in over 18 frames (0.23.1 drew it in one), and the banner opens over 9 frames and closes over 7 (one each before). Switching tabs stays at 5.1% janky frames against 5.0% before, both orders measured (#230, ZHA-8243).
- With Reduce Motion on, screens opened inside MoM, Discovery programmes and Settings now appear at once like the rest of the app; before, they still slid in (16 to 23 moving frames on the Mblu 21, now 1 to 2) (#230, ZHA-8243).

The reference screens are unchanged: they show screens after loading.

## 0.23.1 - 2026-11-29

### Fixed

- After a force close, the Archived row and the Starred and Tickets shortcuts no longer pop in a moment after the chat list and push every conversation down in one frame: what the phone already knows is on screen together with the first conversations. The offline banner and these rows now grow and shrink smoothly even while the list is still loading, instead of finishing in one frame; with Reduce Motion they appear and disappear at once. Recorded on the Mblu 21: after a cold start 0.23.0 moved the rows by the height of the shortcuts in one frame, this version does not move them; the offline banner opens and closes over 11 to 13 frames. Scrolling the chat list stays at 6.7% janky frames against 6.9% before, three rounds each (#235, ZHA-8252).

The reference screens are unchanged: they show screens after loading.

## 0.23.0 - 2026-11-29

### Changed

- A photo in a chat shows a blurred preview of itself at its final size while the picture loads, then fades the picture in (no fade with Reduce Motion), instead of an empty grey tile. The server sends the preview, a ThumbHash of about 28 characters, with each picture; older servers without it leave the tile as before. Recorded on the Mblu 21 with the network held to 40 KB/s: the grey tiles of 0.22.0 stayed empty for 1.5-3 s, the previews show from the first frame after the thread opens. Scrolling the same photo thread: 8.1% janky frames against 12.9% before, one run each (#233, ZHA-8240).

The reference screens are unchanged: they show screens after loading.

## 0.22.0 - 2026-11-30

### Changed

- Discovery, MoM and Activity keep their last answer on the phone across launches, per account, and refresh it in the background; Discovery and MoM also load in the background shortly after the app starts. On the Mblu 21, MoM first opened after a launch shows its meetings at once instead of after 2.6 s, and Discovery after 0.5 s instead of 1.8 s. A kept answer is deleted when its account signs out, when the server refuses that account access, and when the programme leaves the account's list of programmes (#227, ZHA-8236).

### Fixed

- Opening a conversation no longer jumps. The thread drew its 200 newest messages with guessed heights and corrected the scroll position about 1.1 s after the tap; it now draws the newest messages first and fades them in where they stand, and older messages appear only when you scroll up to them. Recorded on the Mblu 21 over four openings: no frame changes later than 0.55 s after the tap. Without messages on the phone the thread shows "Loading messages" instead of empty bubbles. Thread scrolling stays at 5.6% janky frames against 5.7% before (#227, ZHA-8236).

The reference screens are unchanged: they show screens after loading.

## 0.21.1 - 2026-11-29

### Fixed

- Going back from a conversation to the chat list, and opening a conversation, no longer flashes a scroll bar at the right edge. Android wakes a list's scroll bar each time the list becomes visible again; measured on the Mblu 21 over three rounds of opening a conversation and going back, 0.21.0 showed the bar in 87 of 306 recorded frames and this version in none. The lists of Chat, Archived, Discovery, MoM, Activity and the client Home, and the message list of a conversation, no longer show a scroll bar, like WhatsApp (#229, ZHA-8247).

The reference screens are unchanged: the scroll bar shows only in motion.

## 0.21.0 - 2026-11-29

### Added

- Archived is its own screen. It slides in from the chat list and slides out again, and the back gesture, the back button and the arrow in its header all return to the chat list. Before, Archived replaced the list in place with no transition, and back closed the app (#225, ZHA-8235).
- After a cold start the filter chips, the Archived row and the Starred and Tickets shortcuts show at once from what the account last loaded, instead of popping in when the server answers (#225, ZHA-8235).

### Changed

- The top bar of Chat, Discovery, MoM, Activity and the client Home keeps one colour, the screen background, at the top and while the list scrolls under it, like WhatsApp. Measured on the Mblu 21, the bar reads #100F11 (dark) and #F4F4F5 (light) in both positions; before, it turned #1C1B1F and #EFEFF1 once scrolled (#225, ZHA-8235).
- The offline banner, the Archived row and the shortcuts grow and fade in and out; conversations that enter, leave or move in the list animate their place; the unread count on the Unread chip and an empty list fade in. Archiving a conversation counts it in the Archived row at once. Reduce Motion makes all of it instant (#225, ZHA-8235).
- Avatars in lists draw one image with its own recycling key, so a recycled row never shows the previous person's photo for a moment (#225, ZHA-8235).

### Fixed

- The "No connection" banner no longer stays after the connection is back. Android sends the app no network event while it is in the background, so a drop that ended there left the banner until a force close; measured on the Mblu 21, after going to the home screen, airplane mode on for 6 s and off, and reopening 12 s later, 0.20.14 still showed the banner 10 s later and this version showed none. The app now reads the network state again when it comes to the front and every 3 s while it shows offline, and the chat list also counts its open server connection or a list that just loaded as connected. Discovery, MoM, the client Home and Users share the same check. A real outage still shows the banner, after 2 s (#225, ZHA-8235).
- On a tablet showing a conversation beside the list, back closes the conversation instead of the app (#225, ZHA-8235).

The reference screens (chat list, thread, Discovery, MoM, Settings) are unchanged: at rest the chat list, Discovery and MoM match 0.20.15 pixel for pixel on the Mblu 21 except 141 antialiased pixels of the search icon and avatar; the changes above show only while scrolling, offline, or in motion.

## 0.20.15 - 2026-11-29

### Fixed

- Android back closes the top layer first. Back on a panel opened from a chat's menu (Files, Pinned, Search, Threads, Members, Rename, Scheduled, Meeting) returns to the menu, and the panel's header has a back arrow for the same step; the close button and a tap outside still close everything. Back on a Circle import run in MoM admin returns to the run list where you left it, and back on the setup lock step returns to the language step. Before, back closed the whole menu, and on Android 13 to 15 it closed the app from any screen because the system skipped the app's back handling (#224, ZHA-8242).

The reference screens (chat list, thread, Discovery, MoM, Settings) are unchanged.

## 0.20.14 - 2026-11-29

### Fixed

- The app no longer closes when you open a person's profile from the chat header, or open a photo, PDF or place, after Android restarted the app's screen while it kept running. Android does this, for example, when the font size or display size changes. Before, the next such tap closed the app with "The imperative router is unavailable before the first render has finished"; measured on the Mblu 21, the build without the fix closed on that tap after a font size change, the fixed build opened the profile in all three rounds (#220, ZHA-8185).

The reference screens (chat list, thread, Discovery, MoM, Settings) are unchanged.

## 0.20.13 - 2026-11-29

### Changed

- The chip rows of the schedule and edit activity sheet, "Make an activity" and "Schedule a meeting" in a chat, the day and time picker (also in "Make a task" and "Send later") and the GIF categories use the shared chip row of the chat list and Activity: they run to the sheet edge, chips are 36 dp with the same text and fill, and a screen reader hears each row as one choice group. Before, these rows stopped at the sheet padding and used smaller chips of their own. The deadline chips of the activity sheet still wrap so all four stay visible at font 2.0. The GIF category chips keep their 48 dp reach on Android. Measured on the Mblu 21, the emoji panel on the GIF tab stays under the 7% janky frame budget (base 6.7% and 4.7%, after 6.5% and 4.4%) (#219, ZHA-8211).

The reference screens (chat list, thread, Discovery, MoM, Settings) are unchanged.

## 0.20.12 - 2026-11-29

### Fixed

- Activity group titles follow the app language instead of the Odoo account's language. An Indonesian app signed in to an English account showed the MoM recording group as "Meeting recording kept in S3 storage for its Minutes of Meeting"; it now reads "Rekaman rapat yang disimpan di S3 untuk Notulen Rapatnya" (#218, ZHA-8212).

### Known gaps

- An activity's own summary, such as "MoM processing failed", is written by the server in the assignee's Odoo language when the activity is scheduled, so it stays English for an English account (ZHA-8212).

The reference screens (chat list, thread, Discovery, MoM, Settings) are unchanged.

## 0.20.11 - 2026-11-29

### Changed

- Activity has one scrolling chip row: Mine, Discovery, a divider, then the filters of the chosen source. It replaces the source segment, the filter chips (which wrapped onto two rows) and the full-width "Add a to-do" button. The first item now starts 116 dp higher, and 160 dp higher with the system font at 2.0. Every source and filter choice from before is still there. For a screen reader, the sources and the filters are two separate tab lists (#216, ZHA-8189).
- "Add a to-do" is a floating glass button on Mine, like New chat in Chat, and sits in the app bar on short windows (#216, ZHA-8189).

The reference screens (chat list, thread, Discovery, MoM, Settings) are unchanged.

## 0.20.10 - 2026-11-29

### Fixed

- Horizontal chip rows run to the screen edge instead of stopping at the screen padding, so the last chip shows half and reads as scrollable. Before, "Terunggah" on Rekaman, "Dibagikan" on Notulen and "MoM Final" on a meeting were cut at the padding. Tabs and choice chips share one 36 dp chip, so Tindak lanjut no longer shows two chip sizes (#211, ZHA-8174).
- With the system font at 2.0, the chat list and Users filters stay one scrolling row instead of wrapping into three rows that pushed the list down by about 120 dp (#211, ZHA-8174).
- Empty screens share one layout: a 48 dp icon, the title and an optional second line, 32 dp below the top of the list. Before, meeting items and transcripts were plain text in the corner, Passkey and API key sat halfway down the screen, and the chat list, directory and pinned, starred and search lists had no icon. The Passkey add button now has the same style as the API key one (#211, ZHA-8174).
- Search results show the person's or conversation's avatar and line up with the chat list (avatar 48, text 76 dp from the edge) (#211, ZHA-8174).

### Changed

- Leading row icons in Settings, MoM and Discovery use one well: a 40 dp grey circle with a 20 dp grey icon. Purple only marks a selected row (#211, ZHA-8174).
- Rows in the MoM menu and in every action sheet are one 56 dp row, and MoM menu section titles use the label style (#211, ZHA-8174).
- The reference screens in `docs/screens` for the chat list, Discovery, MoM and Settings are refreshed; the thread is unchanged (#211, ZHA-8174).

## 0.20.9 - 2026-11-29

### Fixed

- The emoji, sticker and GIF tabs of the composer panel end 8 dp above the gesture pill or the navigation buttons. Before, the open panel dropped the composer's bottom gap and the tabs sat inside the navigation area: 12.6 dp into the gesture pill on the Mblu 21, and 36.6 dp into the three-button bar, where tapping Stickers pressed Home (#212, ZHA-8184).
- Before the keyboard has opened once, the panel is 300 dp plus the navigation inset, like a keyboard, so it still shows two full rows of emoji above the lifted tabs (#212, ZHA-8184).
- The last row of the location picker ends 8 dp above the gesture pill instead of 4 dp (#212, ZHA-8184).

### Changed

- Every control at the bottom of the screen (tab bar, new-chat button, undo bar, navigation rail, call screens, media and PDF viewers) takes the navigation inset from one helper, and `npm run lint` fails on any other read of the bottom inset; their positions are unchanged. The reference screens in `docs/screens` show the composer closed and are unchanged (#212, ZHA-8184).

## 0.20.8 - 2026-11-29

### Added

- Reference screenshots of the chat list, a conversation, Discovery, MoM and Settings in light and dark, taken on the test phone, in `docs/screens`; cutting a release now refreshes them when it changes one of those screens (#210, ZHA-8171).

### Fixed

- Icons say what they mean: phones and computers in Devices show a phone and a laptop instead of a handset and a table, the email row of a profile shows an envelope instead of the send arrow, and "Pinned messages" in the conversation menu has its own icon instead of the pin used by "Pin conversation" (#210, ZHA-8171).
- The emoji, sticker and GIF tabs, the emoji category tabs and the GIF category chips of the composer panel can be tapped up to 48 dp around them on Android, the Android touch size; before, a tap just below a 32 dp chip landed on the first GIF and sent it (#210, ZHA-8171).
- Chat backgrounds fill three columns across the screen at 3:4 instead of fixed 96 dp tiles that left a gap on the right (#210, ZHA-8171).

### Known gaps

- The GIF and sticker search fields still read "Search KLIPY" in Indonesian: KLIPY's attribution rules require that placeholder (#210, ZHA-8171).

## 0.20.7 - 2026-11-29

### Fixed

- Activity rows no longer show a done check on work that is not done: an activity of an unknown type shows the task icon, and an overdue activity on the red band shows the alert icon. Before, a late "MoM processing failed" row carried a check mark (#208, ZHA-8173).

## 0.20.6 - 2026-11-29

### Fixed

- The client Home tab bar starts right under the status bar like the other tabs; it sat 40 dp lower because the top inset was added twice (#205, ZHA-8172).
- Every pushed screen in Discovery, MoM, records, Settings and Users shares one header: the back button sits at the same place as on the tab bars, the title uses the tab bar title size, a subtitle goes under it, and on scrolling pages the header stays fixed above the content. Before, Discovery and MoM used a smaller title with the back button 12 dp from the edge, and Settings put it 24 dp in, so the back button and title moved between screens (#205, ZHA-8172).

## 0.20.5 - 2026-11-29

### Added

- Four glyphs drawn to the Kaitech icon spec: device, laptop, mail and pinned messages. No screen uses them yet (#203, ZHA-8170).

### Fixed

- Android switches follow Material 3: an off switch shows an outlined thumb on an edged track, so it no longer disappears on a dark card, and an on switch shows a light thumb on the primary track; iOS keeps the system switch. Applies to every settings toggle and the recording consent row (#204, ZHA-8169).
- Sheet and dialog titles use the 22/28 title size instead of the 16/24 row size (#204, ZHA-8169).
- A disabled button keeps its shape and colours at 0.38 opacity instead of turning into a grey slab, as in the "Start chat" sheet (#204, ZHA-8169).
- The glass tab bar and the new-chat button carry a visible edge in dark mode on Android (2.12:1 against the background instead of 1.11:1 against the glass), and the solid versions shown with reduce transparency or high contrast keep the same edge (#204, ZHA-8169).

## 0.20.4 - 2026-11-28

### Changed

- Architecture docs state when the client Home may stop sending `questions_left`: builds 0.17.0 to 0.20.1 read it, so it can go only once a minimum app version at or above the first release carrying #194 is enforced. No app behaviour change (#197, ZHA-8163).

### Fixed

- A selected emoji category, sticker source, emoji in the picker and your own reaction in the message actions draw the selection tone with a 2 dp outline, so the selection reaches 3:1 against every surface instead of 1.03 to 1.33; cells keep their size and touch area. Selected emoji category and sticker source icons switch to the filled variant (#196, ZHA-8160).
- Every one-line list filter (activity assignee, call invite, minutes screens, records relation, record list, sections, choice sheets) uses the 48 dp search capsule with a search icon instead of the floating-label field, and the capsule draws the 2 dp focus outline while it has focus (#200, ZHA-8153).

## 0.20.3 - 2026-11-28

### Fixed

- A selected chip, segment, day or quick reply draws the light selection tone with a 2 dp outline instead of a solid purple fill: the chat list filters, Coworker ticket scopes, Discovery segments and quick replies, activity filters, schedule choices, search filters, GIF categories and the activity date grid. The outline keeps 3:1 against every surface where the tone alone reached 1.10 to 1.33; chips keep their width and a quick reply keeps its height. Today in the date grid is a 1 dp ring so it stays distinct from the selected day (#187, ZHA-8131).
- Android links use the Material 3 primary (`#705289` light, `#DDB9F8` dark), 5.61:1 and up against every surface; iOS links stay on the iOS tint (#187, ZHA-8131).

## 0.20.2 - 2026-11-28

### Fixed

- Client Home: an interview row is named by its topic and says where it stands (summary to confirm, questions waiting, all answered, not started) with its closing day, instead of "0 questions left"; it stays tappable while the interview is open. A client's contact settings show email, phone and time zone only, without the team's calendar privacy, signature and out of office; "Odoo account" reads "Account" (#194, ZHA-8138).

- Users: the search field is the 48 dp search capsule shared with the Search screen, so its label is no longer clipped under the header; the list uses the same header and insets as the person screen and every Settings page; the role chips run to the screen edge so a cut chip shows the row scrolls, and wrap at large font sizes; a person's history shows the five newest entries with "See all", keeping Deactivate within reach (#193, ZHA-8139).
- Indonesian wording on the Users, client Home and new conversation screens is consistent: role names inside a sentence are lower case ("Jadikan Rina admin?"), the external role reads "Eksternal" everywhere, and Program, Programme and programme are all "program". A person in no programme reads "Belum jadi anggota program mana pun." instead of "Anggota 0 Programme", and the Coworker row of a client's new conversation list says what it does ("Menjawab soal program Anda") instead of repeating "Coworker" (#191, ZHA-8140).

## 0.20.1 - 2026-11-28

### Changed

- Lint now fails on spacing, radius, font size, line height, elevation, duration, colour and icon size outside the design scale, on `Pressable` or `Touchable*` imported from `react-native`, and on an unbounded ripple on a rounded style. Existing hits are listed per file and the list can only shrink. No app behaviour change (#186, ZHA-8114).

### Fixed

- The dot of a list radio (Settings, the Discovery programme picker, the minutes screens) sits in the middle of its ring: ring, stroke and dot are whole pixels with an even gap at every density. On the Meizu Mblu 21 (density 1.75) the dot was 1.0-1.2 px off centre in all 12 selected rows measured, light and dark, font 1.0 and 2.0, and is now 0.0 px; the ring is 39 px instead of 38-38.5 px (#189, ZHA-8133).

### Known gaps

- The radio fix has been measured on the Mblu 21 only. At densities 1, 2 and 3 (iPhone included) the geometry stays 22/2/10 dp; other fractional densities are covered by unit tests only (#189, ZHA-8133).

## 0.20.0 - 2026-11-28

### Changed

- iOS colours use one tint like the system: `#5F2E91` light and `#C4A8EE` dark, with near-black text on dark-theme tint fills; a press dims the control instead of darkening it (#188, ZHA-8128).
- iOS: the new-chat button is a glass circle with a tint icon instead of a purple disc: system glass on iOS 26, blurred glass before, and a plain circle with an edge when Reduce Transparency or Increase Contrast is on (#188, ZHA-8128).
- iPad: the side rail marks the current tab with the selection tone, like the tab bar, instead of a purple fill; the tab bar's solid fallback uses the same shadow as its glass (#188, ZHA-8128).

### Known gaps

- None of the iOS changes have been seen on an iPhone or iPad; they are proven by render tests and the contrast table only (#188, ZHA-7277).

## 0.19.0 - 2026-11-28

### Changed

- Android colours follow Material 3 from the Kaitech seed instead of the brand purple: primary `#705289` light and `#DDB9F8` dark, with dark text on dark-theme primary fills. The deep `#441D65` stays for the wordmark, splash and app icon (#178, ZHA-8127).
- Android: the new-chat button is a glass circle like the tab bar, with a purple icon, instead of a purple rounded square. On the Meizu Mblu 21 chat list scrolling measured 1.4% janky frames against 2.1% before, p99 23-24 ms against 24 ms (#178, ZHA-8127).
- Composer: the microphone at rest is a glass circle with a grey icon; send stays a filled purple circle and appears only when there is something to send; a held recording grows to a filled 72 dp circle; the slide-to-lock pill and the "hold to record" hint are glass capsules. The shapes apply on iOS too, the colours there are unchanged. Thread scrolling measured 2.0% janky frames against 2.3% before, p90 18 ms against 16 ms (#178, ZHA-8127).
- Shapes: single-line search fields (emoji, GIF, sticker, location, forward, add people, search in conversation), the undo bar, the text format bar and its buttons, and the call and date notices in a thread are capsules; the Android outlined text field has 14 dp corners instead of 4. The minutes table header is grey instead of a purple band (#178, ZHA-8127).
- Destructive colours follow the design rule: a badge with a number sits on the darker red with white or near-black text (6.5:1 light, 9.6:1 dark), icons on a red button stay white (#178, ZHA-8127).

### Fixed

- Discovery heatmap: numbers in the cells keep at least 4.5:1 against their tint on both platforms and themes; the text colour is picked by contrast and the two darkest steps are deeper (#178, ZHA-8127).

### Known gaps

- Selected chips, segments, days and the tablet rail indicator are still filled purple; the design rule asks for the selection tone, which a follow-up changes (#178, ZHA-8126).
- Android `link` text is still `#5F2E91` / `#C4A8EE`; the design rule makes it the primary colour (#178, ZHA-8126).
- iOS keeps its current purple until its own task; the composer and lock pill shapes on iOS have not been seen on a device (#178, ZHA-8127).

## 0.18.0 - 2026-11-28

### Added

- Chat tab: the bottom bar, the tablet rail and the iOS 26 tab bar show how many conversations have unread messages, the same number as the Unread chip in the list, from one count over the chip's own filter rule; hidden at 0, "99+" above 99, and it follows reads and "Mark as unread" at once. Screen readers hear "Chat, 3 unread". The Chat badge is the primary purple so it stays apart from the red Activity badge. On the Meizu Mblu 21 the tab and the chip matched through 0, 2, 1 and 2 again, and chat list scrolling stayed at 1.4% janky frames against 1.3% on main (#169, ZHA-8108).

### Changed

- The Unread chip caps its number at "99+" like the tab; the tablet rails share the bar's badge, so the Android rail badge is 18 dp with 10 sp text instead of 16 dp and 11 sp (#169, ZHA-8108).

### Known gaps

- The Chat count covers the conversations already loaded in the list, as the chip always did; archived conversations are not counted and muted ones are (#169, ZHA-8108).
- The badge was checked on the phone in dark theme only, and the tablet rails and the iOS tab bar only in unit tests (#169, ZHA-8108).

## 0.17.0 - 2026-11-28

### Added

- Roles: the app reads the account's role and capabilities from the server's profile at sign-in and on every profile refresh, and draws tabs and screens from them; it no longer asks the server for group membership (#175, ZHA-8099).
- Client accounts: a Home tab with one card per Programme, from which the client opens an interview in the browser, sends a requested file, asks for a minutes correction and reports a to-do done, with loading, empty, failed, offline and refused states. Chat lists only the people of their own Programmes. A link to a team screen opens "This page is for the Kaitech team." with a way back to Home (#175, ZHA-8099).
- Users (Settings, for admins and superadmins): search and role filter, a person's role, capabilities, Programmes and history, invite, deactivate and reactivate. Roles the actor may not give stay visible and disabled with the reason; a role change reads the person again first and stops, naming who changed it, when someone got there before (#175, ZHA-8099).
- Users: the person screen names the Programmes the person is in under the count, and "And N more" for the rest (#182, ZHA-8099).

### Changed

- Settings for a client account leaves out Notifications and the password change, which the server refuses to client accounts, and Devices lists only the app's devices (#175, ZHA-8099).
- Android: outlines on rounded elements (chips, pills, cards, bubbles, the composer) are 1 dp rounded to whole pixels instead of one device pixel, 2 px on the Meizu Mblu 21, so their curves no longer break into steps; straight dividers keep one pixel. Lint rejects a one-pixel line on a rounded style (#174, ZHA-8109).

### Fixed

- Android: pressing a round or pill element (icon buttons, chips, the Tickets entry, the composer buttons, message bubbles) no longer lights up a square. The ripple stays a circle inside the shape; on the Mblu 21 the corner pixels of the bounding box keep the background colour while held. Thread scrolling measured 1.9% janky frames against 1.3% on main in the same session, inside main's spread of 0.95-2.6% that day (#174, ZHA-8109).

### Known gaps

- iOS 26 and later: a link to a team tab opens nothing for a client account instead of the team-only page, because the system tab bar blocks navigation to hidden tabs (#175, ZHA-8099).
- The interview link from Home was checked in Chrome on Android only; the iOS browser has not been checked on a device (#175, ZHA-8099).
- An account whose first profile read fails counts as the team until the next profile read, so a client may briefly see team tabs whose calls the server refuses (#175, ZHA-8099).
- Opening the minutes PDF from Home was tested in unit tests only; lab0 had no rendered minutes to open on a device (#175, ZHA-8099).
- The thicker outlines were not checked on an iPhone, where they are 3 px, nor in dark theme on the phone; pills and cards get a circular ripple in their middle rather than one the full shape of the pill (#174, ZHA-8109).

## 0.16.0 - 2026-11-28

### Changed

- Chat: Starred and Tickets above the conversation list share one row split into two cells, each its own button, instead of two stacked full-width rows; the space above the first conversation shrinks from 108 dp to 58 dp on the Meizu Mblu 21. A lone entry takes the whole row; at large font sizes or in a window under 360 dp the two cells stack instead of cutting their labels (#171, ZHA-8111).
- Chat: Tickets have their own ticket icon (a notched stub with perforation) in that row and on ticket cards, instead of the Coworker sparkle; the down arrow that suggested the row would unfold is gone (#171, ZHA-8111).

## 0.15.3 - 2026-11-28

### Fixed

- Chat, Discovery, Activity and MoM: once a list scrolls under the top bar, the status bar above it takes the same colour as the bar, as in WhatsApp; before, only the bar changed and the status bar stayed the page colour. Both change on the same frame. On the Meizu Mblu 21 the status bar and the bar read the same pixel colour in light and dark theme, at the top and scrolled, on all four screens; chat list scrolling measured 0.49% janky frames against 0.61% before (#170, ZHA-8107).
- Chat: the voice message mini player sits under the top bar instead of above it (#170, ZHA-8107).

### Known gaps

- The wide two-pane layout on tablets was checked in code only, not on a device (#170, ZHA-8107).

## 0.15.2 - 2026-11-28

### Fixed

- Chat: scrolling a conversation or the chat list no longer replies to a message or opens a row's actions by accident. As in WhatsApp, a swipe starts only after the finger moves 28 dp sideways while staying within 14 dp up or down; a drag that starts up or down stays a scroll for the whole touch, also in a list too short to scroll. Replying needs a 100 dp pull (was 80) and a row opens its actions after about 100 dp (was about 77). On the Meizu Mblu 21, 30 adb scroll strokes at 30 degrees from vertical opened 30 rows before and none after; deliberate swipes still replied and opened 10 of 10 (#168, ZHA-8106).
- Docs: shape and colour language for controls (#177, ZHA-8126).

### Known gaps

- The scroll test draws straight lines with adb; a real thumb's curve was only approximated, and the swipe was not tried on an iPhone. Chat list scrolling measured 1.4% janky frames against 1.1% before, inside the per-run spread (#168, ZHA-8106).

## 0.15.1 - 2026-11-28

### Fixed

- Chat: messages from one sender within 5 minutes form a group, as in Telegram and Signal. The first bubble carries the sender's name, the last one carries the tail and, in a group, the photo beside its bottom edge; the tail is now a curl that points at the photo instead of a squared corner (#173, ZHA-8105).
- Chat: Coworker cards (tickets, questions waiting on a decision, decision and record cards) sit in the same column and at the same width as the bubbles, instead of starting further right and running to the screen edge. A card breaks a group, so the message after a card shows its sender again (#173, ZHA-8105).
- Chat: a card waiting on a decision no longer repeats the question, the recommendation and the options the Coworker's message just above already shows; it names who decides and then shows the answer or the Answer button. Ticket cards leave out status lines written in the server's language, since the status chip already says the state (#173, ZHA-8105).
- Chat: the sender's photo and the ticket filter tabs take at least 48 dp to tap (#173, ZHA-8105).
- Docs: a measurable visual quality standard and its counting script (#172, ZHA-8112).

### Known gaps

- Reminders and escalations of a ticket ("Reminded ...", "Raised with ...") no longer show as the ticket card's last line; they stay in the ticket's timeline and in the reminder message itself (#173, ZHA-8105).

## 0.15.0 - 2026-11-28

### Added

- Chat: Coworker tickets. When the Coworker takes on a piece of work, its ticket card shows in the conversation with the number, title, who asked, the state and the latest step, and it updates live while the Coworker works. Tapping it opens the ticket with its steps, Follow and Stop (#166, ZHA-8087).
- Chat: when a ticket waits on a decision, a card names the person who decides, the question and the Coworker's recommendation. Only that person gets the Answer button and the answer sheet, with the recommended option first; it is disabled while the phone is offline. Others see who decides (#166, ZHA-8087).
- Chat: a Tickets entry above the conversation list with Waiting on me, I asked and My conversations (#166, ZHA-8087).

### Changed

- Chat: the last ticket read is stored per account and shown only while the phone is offline. When the server says the account may no longer read a ticket, the stored copy is deleted and the card disappears; removing the account deletes all its tickets (#166, ZHA-8087).

### Known gaps

- Tickets need a server with Coworker tickets (lab0 from 28 Nov 2026). Checked on the Meizu Mblu 21; not tried on an iPhone (#166, ZHA-8087).

## 0.14.6 - 2026-11-28

### Fixed

- MoM, Discovery and Activity: on Android the pull-to-refresh circle no longer appears over the first control of a list when the app reloads it by itself (opening a tab with data older than 30 seconds, reconnecting, polling). It covered "Record a meeting" in MoM, the counts card in Discovery and the filter chips in Activity; the circle now shows only for a pull. Checked on the Meizu Mblu 21 in dark theme, at 200% font size and in landscape (#163, ZHA-8086).
- Lists: a pull that lands while the same list is already loading keeps the circle up until that load answers, instead of dropping it before the data arrives; this covers the Chat list and the archive too (#163, ZHA-8086).

### Known gaps

- The iOS spinner follows the same rule but has not been tried on an iPhone (#163, ZHA-8086).

## 0.14.5 - 2026-11-28

### Fixed

- Chat and Coworker: on Android, while the attach sheet is open, TalkBack no longer reaches the conversation behind the dimmed area. The header, message list and message field are hidden from the screen reader until the sheet closes, and closing it, Back included, puts the screen reader back on the attach button. On the Meizu Mblu 21 the screen-reader tree with the sheet open dropped from 61 conversation items to none (#162, ZHA-8085).
- Chat: in landscape the attach sheet stops below the status bar and its contents scroll, so the first row (Gallery, Camera, Document, Location) is no longer cut off at the top (#162, ZHA-8085).

### Changed

- Developers: docs/e2e.md records the Mblu 21 frame budget (at most 7% late frames and a p99 of 30 ms per scenario) and the thread numbers it is based on (#161, ZHA-7969).

### Known gaps

- Android: returning the screen reader to the attach button is covered by tests but has not been tried with TalkBack switched on; the Mblu 21 is shared and TalkBack changes its gestures (#162, ZHA-8085).

## 0.14.4 - 2026-11-27

### Added

- Developers: `scripts/phone-jank.mjs` also measures scrolling a thread, opening and closing the emoji panel, and opening and closing a thread, and fails when a scenario does not end in the measured thread (#159, ZHA-7969).

### Changed

- Chat: on Android a conversation slides in from the right and back out, as in WhatsApp, instead of the system fade-and-stretch; nothing moves when reduced motion is on (#159, ZHA-7969).

### Fixed

- Chat: scrolling a conversation on Android no longer stutters. Message bubbles keep one corner radius and draw the small corner as a patch of their own colour, so the bubble shape is unchanged but Android no longer redraws each bubble on the CPU while the list moves. On the Meizu Mblu 21 late frames while scrolling dropped from 10.9% to 1.8% and the worst frame from 82 to 24 ms (#159, ZHA-7969).
- Chat: the emoji panel opens without a stall on its first frame. The emoji grid stays ready after the panel first opens, and the chat background no longer resizes while the panel or keyboard moves; reopening the panel reloads saved stickers and recent emoji and starts with an empty search. On the Mblu 21 late frames dropped from 13.2% to 5.9% and the worst frame from 93 to 24 ms (#159, ZHA-7969).
- Chat: opening and closing a conversation dropped from 11.1% to 6.6% late frames on the Mblu 21, and the attach sheet from 7.0% to 3.4% (#159, ZHA-7969).

### Known gaps

- On the Mblu 21 the emoji panel (5.6-5.9%) and opening and closing a conversation (6.6%) stay above the 5% late-frame target. This phone composes the taskbar, status bar and screen corners on the GPU every frame, so the app waits about 9 ms for a free buffer, and opening a conversation creates about 150 views at once (ZHA-7969).
- With the GIF tab as the last tab, the emoji panel rebuilds the GIF grid on every open, as before (ZHA-7969).

## 0.14.3 - 2026-11-27

### Added

- Developers: `scripts/phone-jank.mjs` measures late frames, p90 and p99 of the voice-note slide, the attach sheet and the locked recording on a physical phone, and fails above a limit (#140, ZHA-7946).

### Fixed

- Chat: holding the microphone anywhere on the button and sliding left now cancels the voice note on Android; before, starting on the right half of the button fired the system Back gesture, which paused the recording into a draft and closed the chat. Checked on the Meizu Mblu 21, whose right-edge gesture zone covers half of the button (#140, ZHA-7946).
- Chat and Coworker: on Android the attach sheet opens inside the screen instead of in a separate window, so its first frame no longer stalls, and Back closes the sheet without leaving the conversation. On the Mblu 21 the worst frame while opening and closing it dropped from 77-89 ms to 18-25 ms, and the share of late frames from 5.8-6.2% to 3.2-4.6% (#140, #157, ZHA-7946).

### Known gaps

- Android: the attach sheet has not been checked with TalkBack; without a separate window, focus may move to the conversation behind the dimmed area while it is open (#140, ZHA-7946).
- On the Mblu 21 the 90th-percentile frame time of the thread screen stays around 14-17 ms, above the 11.1 ms of a 90 Hz frame; the GPU takes 4-6 ms per frame, the rest is main-thread and render-thread work on this phone (ZHA-7946).

## 0.14.2 - 2026-11-27

### Fixed

- Calls: a person who answers but whose call takes more than about 16 seconds to connect is no longer hung up by the caller with "No answer" while the conversation records an answered call; the caller keeps ringing until the 45-second limit, and a person who never connects is still ended about 12 seconds after it (#155, ZHA-7966).

## 0.14.1 - 2026-11-27

### Fixed

- Calls: a call you place shows "Calling…", then "Ringing…" until someone else joins, and the clock starts at 00:00 when they do; before, it counted from the moment the phone reached the call room, so an unanswered call read 00:03, 00:11. A one-to-one or group call that nobody answers, or that the other side declines, ends with "No answer" (#129, ZHA-7966).
- Chat: a call nobody answered now reads "No answer" for the caller and "Missed call" for the people called, without a duration, and an answered call counts its minutes from the answer; before, an unanswered call of 15 seconds read "Call · 1 min". A call notice that arrives while the conversation is open updates when the call starts and ends, instead of keeping "Call" with no duration until the conversation is reopened. Needs `kaitech_mobile` 19.0.1.13.0 on the server (#129, ZHA-7966).

### Known gaps

- Android: the ongoing-call notification still counts from the moment the phone reached the call room, not from the answer (#129, ZHA-7966).

## 0.14.0 - 2026-11-28

### Added

- Calls: in a voice call held to the ear, the screen turns off and ignores touches, and turns on again when the phone moves away, like the phone app. It only happens while the call screen is open, nobody shows a camera or screen share, and the sound plays from the earpiece; the speaker, a Bluetooth or wired headset, picture-in-picture, the background or the end of the call keep the screen on. Checked on the Meizu Mblu 21: the proximity screen-off lock was held 1.4 s after answering, released 0.8 s after the other person turned a camera on and 0.2 s after choosing the speaker or hanging up, and taken back when the camera or speaker went off (#144, ZHA-7992).

### Fixed

- App lock: when signing out from the lock screen fails, the Sign out button stops spinning and the lock screen says so, instead of spinning forever (#149, ZHA-7439).

### Known gaps

- iOS: the screen-off at the ear is built and compiled, not checked on a device (#144, ZHA-7992).

## 0.13.0 - 2026-11-27

### Changed

- App icon and splash: the icon is now the kaitech.io favicon mark on Android (adaptive background, foreground and monochrome) and on iOS (any, dark and tinted, compiled from the Icon Composer stack), and the splash uses the same mark. The retired icon assets are gone (#146, ZHA-8004).
- Floating capsules in the light theme (tab bar, call controls, chat composer): the pale purple glass sat at 1.14:1 against the screen and its buttons at 1.14:1 against the capsule, so both blended into white. The glass colour is now a deeper lavender at a higher opacity from one token, at 1.33:1 against the screen and 1.26:1 for a button against the capsule, while every label and icon on it keeps its contrast over light and dark content. The dark theme is unchanged (#151, ZHA-8064).

### Fixed

- Chat composer: while typing, the emoji button sat about 3 dp from the end of the message capsule, almost against the send button; it now sits as far in as the attach button on the other end (14 dp from the edge) whether the field is empty, has text, or the emoji panel is open, and every button in the capsule is at least 48 dp. The send button takes the capsule's own shadow, so the two read as one row (#150, ZHA-8058).
- Chat: a "Call in progress" notice was almost twice as tall as an ended call's notice. Both are now the same pill; Join still takes a 48 dp touch without making the pill bigger (#150, ZHA-8058).
- Lists: a refresh indicator could stay up after the refresh finished because the native call that releases it ran before the view had mounted; it is retried until it takes effect (#145, ZHA-7439).

### Known gaps

- iOS: no device check. The iOS 26 icon stack is compiled and present in the release IPA, but the glass look behind sign-in has still not been seen (ZHA-7277). The IPA measures 26,751,577 bytes at 144a8b3, +8.6% on the 24,623,415 byte baseline (limit +15%); its JS bundle is 9,702,966 bytes, +5.9% on 9,159,155.

## 0.12.0 - 2026-11-27

### Changed

- Tab bar, call controls and the chat composer: all three are now floating glass capsules in Kaitech colours with a thin edge and a soft shadow, so they stand apart from a white or dark background instead of blending into it. iOS below 26 blurs what is behind them; Android uses a tinted glass without blur, because blur added about 3 ms per frame while scrolling on the Meizu Mblu 21. With Reduce Transparency or high contrast on they turn solid (#141, ZHA-7978).
- Chat composer: it floats over the conversation with no bar behind it, so the messages scroll up to the bottom edge and the last message still ends above the capsule. Attach, emoji, camera and the text line now sit on one centre line with the send button (#141, ZHA-7978).
- Larger pills: the tab bar is 68 dp tall instead of 64, the composer 52 dp instead of 44, and call buttons 56 dp instead of 52, from one shared size set; on phones narrower than 360 dp the five call buttons shrink to fit, never below 44 dp (#141, ZHA-7978).

### Known gaps

- Opening and closing the keyboard in a conversation measured about 1.8 ms more per frame at the 90th percentile on the Meizu Mblu 21 (34.3 against 32.5 ms, 6 alternating rounds), about 1 to 2 extra janky frames per keyboard open; the floating composer was kept by choice. Typing, scrolling, tab switches and cold start were not worse (#141, ZHA-7978).
- iOS: no device check. Unit tests cover the iOS below 26 blur capsule and the Release IPA builds (+0.05%); the iOS 26 Liquid Glass look behind sign-in has not been seen (ZHA-7277).

## 0.11.0 - 2026-11-27

### Added

- Chat: swipe a message right to reply to it, like WhatsApp; a short swipe, swiping back, or a cancelled gesture does not reply, and deleted messages and system notices cannot be swiped. Long-pressing a message, sending, and adding a reaction now vibrate. Dragging a voice note's waveform still seeks instead of swiping the message (#131, ZHA-7967).
- App lock: a phone with only a screen PIN (no fingerprint enrolled) can now turn app lock on; before, Settings showed no app lock at all on such a phone (#110, ZHA-7439).

### Changed

- Chat: the format bar (bold, italic, code, link, quote, list) appears only while text is selected, so typing keeps the full thread height; all six actions fit on a 411 dp screen. The thread title gets about 207 dp instead of 163 dp, so "Uji Chat Web (ZHA-7238)" fits without being cut. Measured on the Meizu Mblu 21 (#131, ZHA-7967).

### Fixed

- App lock: when the device's screen lock was removed while app lock was on, every unlock failed and only clearing app data helped; the lock screen now says why and offers sign-out behind a confirm (#139, ZHA-7439).
- Lists: data invalidated while it was still loading (for example the MoM list right after an upload finished) is refetched at once instead of showing the older answer until the stale timer ran out (#115, ZHA-7439).

### Known gaps

- Chat scroll on the Meizu Mblu 21 measured 28.8% janky frames with swipe-to-reply against 27.2% without (slow UI thread 1557 against 1561, 3 alternating rounds on the 0.9.0 base); the gap sits inside the per-pass spread but is not proven regression-free (#131, ZHA-7967).
- iOS: swipe-to-reply against the iOS back gesture has no device check; the changes are shared code covered by unit tests (#131, ZHA-7967).

## 0.10.3 - 2026-11-27

### Fixed

- Chat: a wide table in a message can be scrolled sideways on Android, so you can reach its last column. Before, the long press on the message held every finger movement and the table never scrolled. Holding a table still opens the message actions. Measured on the Meizu Mblu 21 with a six-column table: scroll position stayed at 0 on 0.10.2, and reached 252 after a drag and 485 (the last column) after a fling on this build (#142, ZHA-7977).

### Known gaps

- iOS: no device check; the change is shared code covered by unit tests (ZHA-7977).

## 0.10.2 - 2026-11-27

### Fixed

- Touch targets: every control a finger can tap now takes at least 44 by 44 dp. A settings row with a switch (Tap to record, Out of office, Picture in picture, App lock and the others) flips when you tap anywhere on the row, and a screen reader hears it as one switch. Filter chips in Chat, Search and Activity, GIF chips, emoji categories, reaction pills, voice note controls and the other small controls keep their look but accept taps up to 44 dp, without taking taps meant for the control next to them. Measured on the Meizu Mblu 21: taps 2.9 to 4.6 dp outside a chip's drawn edge selected it in 0 of 5 cases on 0.8.0 and 5 of 5 on this build; tapping a switch row's text flipped the switch in 0 of 3 cases before and 3 of 3 after (#133, ZHA-7965).
- Existing controls that took taps from a neighbour no longer do: the composer's emoji/keyboard button (2 dp of the text field), the format bar's hide button (4 dp of the last format action), the media and PDF viewer bar buttons (4 dp of each other) and the poll option remove button (8 dp of its field) (#133, ZHA-7965).
- Files: the detail line of a PDF or file card takes two lines instead of cutting off, and a long file name breaks after `_`, `-` or `.` instead of inside a word (#133, ZHA-7965).

### Changed

- A message with reactions or a thread link is 8 dp taller, wrapped rows of reactions are 12 dp apart, and the emoji category row and the GIF chip row each have 4 dp more space below, so the taps below a pill or chip stay with it (#133, ZHA-7965).

### Known gaps

- The composer text field measures 43.4 dp (the 44 dp field minus its 1 px border), and on screens narrower than 396 dp each emoji category is the panel width divided by nine, under 44 dp (#133, ZHA-7965).
- iOS: no device check; the changes are shared code covered by unit tests (ZHA-7965).

## 0.10.1 - 2026-11-27

### Fixed

- Launch: on Android a cold start no longer shows an empty light screen for about 0.4 s between the splash and the first screen, in the dark and the light theme. The splash now stays until the first screen has laid out and leaves without a fade on Android, and the account's saved theme applies before the first frame. Measured on the Meizu Mblu 21 (15 recordings each, the same 0.8.0 native build with the old and the new JS): empty light frames in 15 of 15 cold starts before, in 0 of 15 after. A cold start opens the Chat list; reopening the app while it still runs returns to the screen you left, as before (#132, ZHA-7964).

### Known gaps

- Launch, measured on the Mblu 21: the Chat list shows a median 1790 ms after the splash appears against 1681 ms before, with overlapping ranges (1484-1883 and 1550-1892 ms); the cause of the difference is not proven. `am start -W` TotalTime rises from a median 1495 to 2002 ms because the first frame drawn is now the Chat list instead of the empty screen (#132, ZHA-7964).
- Launch: with the phone in the light theme and the account set to Dark, 3 of 8 cold starts still show 2 to 3 light splash frames (45-65 ms) right after the Chat list first appears; fixing it needs the account's night mode applied natively before the activity starts (ZHA-7964).

## 0.10.0 - 2026-11-26

### Changed

- Tabs: on phones the tabs sit in a capsule that floats at the bottom of the screen, slightly see-through, with its own look per platform on the Kaitech colours. Android follows Material 3 Expressive: the selected tab opens into a wide slot with its label beside the filled icon, and the indicator stretches while it slides to the next tab and squeezes while a tab is held. iOS below 26 follows the iOS 26 system bar: equal slots with labels under the icons and a lens that slides between tabs. iOS 26 and later keep the system Liquid Glass bar. Tablets keep the side rail (#125, ZHA-7950).
- Tabs: switching tabs gives a light haptic, the Activity badge pops when it appears or its number changes, and the incoming tab screen fades in on the background colour, so nothing flashes white. Reduce Motion turns every animation into an instant change; Reduce Transparency, Increase Contrast and Android high contrast text make the capsule solid. While the keyboard is up the capsule slides away (#125, ZHA-7950).
- Chat, Discovery, MoM and both Activity lists end with room for the floating capsule, and the New chat button and the undo bar sit above it (#125, ZHA-7950).

### Known gaps

- Tabs, measured on the Meizu Mblu 21 against 0.9.0: scrolling and cold start are unchanged, and the worst frame on a tab switch drops from 46-150 ms to 34-38 ms, but each switch now animates about 65 frames instead of jumping in about 9, so about 3 more frames per switch arrive late (88-119 against 31-41 over 20 switches). Neither build meets the ZHA-7946 jank target for tab switches (#125, ZHA-7950).
- iOS: no device. The capsule for iOS below 26 is covered only by unit tests, CI simulators run iOS 26 (the unchanged system bar), and the Liquid Glass bar behind sign-in has not been seen (ZHA-7950, ZHA-7277).

## 0.9.0 - 2026-11-26

### Added

- Chat: polls. Poll in the attach sheet asks a question with 2 to 12 options and an "allow more than one answer" switch. The bubble shows each option with its count and a bar; tapping votes, changes or takes back a vote at once and puts it back when the server refuses (a closed poll, offline). View votes lists who chose what, and the author can close the poll. Every device updates live (#123, ZHA-7807).
- Chat: locations. Location in the attach sheet asks through the Kaitech permission card first, then opens a full-screen OpenStreetMap map drawn by the app (no map SDK or key; tiles come through the lab0 server) to send the current position, a point under the pin, or a search result. The bubble shows a map preview with the place name or address and opens a full map with Open in maps app (#123, ZHA-7807).
- Chat: live location for 15 minutes, 1 hour or 8 hours. Android keeps sending through a foreground service with a notification and a Stop button; the phone posts a new point after moving 20 m or every 2 minutes, the server ends the share when its time is up, and signing out stops it. Measured on the Meizu Mblu 21: about 28 mAh an hour (0.6% of the battery per hour) with the screen off (#123, ZHA-7807).
- Chat: the conversation list, reply quotes and Android notifications show short labels for polls, locations, live locations, stickers and GIFs (#123, ZHA-7807).

### Changed

- Chat: stickers and GIFs in a conversation play only while their bubble is on screen and the app is in front; a GIF plays as a short silent video (video cache capped at 100 MB). A long press on a poll or location opens the message actions, and a pack sticker in a conversation can be added to favourites (#123, ZHA-7807).
- Chat: cached messages keep polls and locations in a field older builds ignore, so installing an older build over this one does not crash on them (#123, ZHA-7807).

### Known gaps

- iOS: live location sends only while Kaitech is open, and polls, locations and live location have not run on an iPhone (ZHA-7807, ZHA-7277).
- Live location uses high GPS accuracy, like WhatsApp; a battery-saving mode is not offered (ZHA-7807).

## 0.8.2 - 2026-11-26

### Fixed

- MoM and Discovery tell empty, failed and offline apart. Offline with nothing loaded shows "No connection" instead of the empty text ("Belum ada rekaman rapat"), a failed load shows the error with Retry, and data already on screen gets a banner saying it is what was loaded last; both tabs reload once when the connection returns (#130, ZHA-7968).
- Chat: in landscape on a phone the New button sits in the app bar instead of floating over the conversation rows; in portrait the list ends with room for the button (#130, ZHA-7968).
- Large text (font scale 1.5 and up): the Chat filter chips wrap instead of being cut off, the attach sheet shows two sources per row so "Dokumen" fits, and the thread title may take two lines (#130, ZHA-7968).

### Changed

- iOS build: `EXPO_MODULES_SCAN_TIMEOUT_MS` sets the Expo module scan timeout (default 5000 ms) through `patches/expo-modules-autolinking+58.1.0.patch`, after a Release build failed when the scan timed out; no app code changed (#124, ZHA-7945).
- Docs: reminder push measured on the Meizu Mblu 21 (#128, ZHA-7944).

## 0.8.1 - 2026-11-26

### Fixed

- Calls: Answer on the incoming-call notification opens Kaitech and joins the call. Until now it did nothing while the phone kept ringing, because Android 12 and later do not let a notification broadcast open an app (#126, ZHA-7944).
- Chat: opening a conversation from a notification after several messages arrived while Kaitech was closed shows the newest message instead of stopping at the last one already on the phone (#126, ZHA-7944).

### Changed

- E2E: `scripts/push-latency.mjs` and the phone flows `.maestro/local/push-message-open.yaml` and `push-call-answer.yaml` measure and repeat Android push on a physical phone; the results on the Meizu Mblu 21 are in [Releases](releases.md#android-push-on-a-physical-phone-zha-7944) (#126, ZHA-7944).
- E2E: the chat fling check fails on half-empty frames (#119, ZHA-7919).

### Known gaps

- Android blocks every push, calls included, to an app the user force-stopped in Settings until it is opened again; [Install the APK](install-android.md#notifications) says so (ZHA-7944).
- Push after hours of Doze, battery use, and phones other than the Meizu Mblu 21 are not measured (ZHA-7944).

## 0.8.0 - 2026-11-26

### Added

- Chat: photos, videos, PDFs and other files preview like WhatsApp. A photo tile keeps its real shape and opens a full-screen viewer with pinch and double-tap zoom; a video shows its first frame, length and a play button and starts playing at once in the viewer; a PDF card shows its first page, page count and size and opens an in-app reader; other files show an icon per kind with a download control (progress with cancel, retry after a failure, share when done). The viewer swipes across every picture and video of the conversation, shares, and saves to the gallery. The same applies to threads, groups, channels and Coworker replies (#102, ZHA-7804).

### Changed

- Downloaded media, previews and their sizes are kept per account under the app cache and removed when the account is forgotten (#102, ZHA-7804).
- E2E: `signed-in/chat-media.yaml` sends a photo, a video, a PDF and a document and checks every preview, the video playing, the swipe, the PDF reader and the document download, inside the message it sent and after clearing a leftover voice draft; it passed on the Meizu Mblu 21 (#102, ZHA-7804).

### Known gaps

- iOS: the media viewer, video playback and PDF reader compile in the IPA job but have not run on an iPhone or the simulator (ZHA-7804).

## 0.7.1 - 2026-11-26

Ships everything listed under 0.7.0, which was not published.

### Changed

- E2E: Android "Time to take action" is stretched to 30 s only in the chat cells, where the voice-note flow taps Undo after a discard; the rows cells keep the default Undo window they wait out (#121, ZHA-7842).

## 0.7.0 - 2026-11-26

Not published: Release run 45777800606 built every asset, but its rows cells failed because the E2E harness stretched every Undo bar to 30 s while the rows flows wait 15 s for it to commit. 0.7.1 ships these changes.

### Added

- Chat composer like WhatsApp in Kaitech colours: attach, the message field with an emoji/sticker/GIF button inside it, a camera button that hides while you type, and one button that is the microphone on an empty field and Send once there is text. The swaps animate on the UI thread, keep the row height, and respect Reduce motion (#106, ZHA-7842).
- Voice notes: hold the microphone to record, slide left to cancel, slide up to lock for hands-free, pause, play the draft, resume, send, or discard with Undo. Recordings under one second show a hint instead of sending; a call, the app going to the background or the 30-minute limit pauses the note into a draft that survives a restart. Playback can seek, change speed, resume where it stopped, mark unplayed notes and play the next one (#106, ZHA-7842).
- Emoji, sticker and GIF panel that replaces the keyboard at the keyboard's height, with search, recent and favourite stickers, and KLIPY stickers and GIFs fetched through the lab0 server (#106, ZHA-7842, ZHA-7807).
- Attach sheet with gallery, camera, document and audio; the camera opens after the Kaitech permission card and the photo is previewed before sending (#106, ZHA-7842).
- Setting "Tap to record" for people who cannot hold the button (#106, ZHA-7842).

### Fixed

- Chat: the session cookie is sent with sticker and GIF images only to the account's own server, and plain-http media from other hosts is not loaded (#106, ZHA-7842).

### Known gaps

- Meizu Mblu 21: recording and the attach menu still drop most frames, as before this release; the cost is the GPU time of the chat thread screen (12 to 25 ms per frame), not the composer (ZHA-7842).
- GIFs work on lab0 only until KLIPY confirms the server proxy in writing. Location, polls and contact cards in the attach sheet wait for a server contract; voice notes show a computed waveform until ZHA-7850's stored waveform is read (ZHA-7842).
- iOS: the composer, the voice-note module and the panel are not tested on an iPhone (ZHA-7277).
## 0.6.1 - 2026-11-26

### Changed

- Android: the tab bar and the floating action button are drawn in React Native instead of Jetpack Compose (`@expo/ui` removed), which brings cold start on the Meizu Mblu 21 back to about 1.2 s from about 1.5 s (#99, ZHA-7439).
- E2E: Android phone cells get a 4 GB emulator and record when adb loses the emulator; Maestro's driver port is pinned below the Android ephemeral range (#111, #117, ZHA-7851). Sign-in runs through a fresh Chrome (#113, ZHA-7882). The Coworker flows ask a real question instead of the text "undefined" (#114, ZHA-7439).
- E2E: the layout check fails when the chat composer ends less than 8 dp above the navigation bar; the merge gate is the required CI checks, the reviewer's approval and the changed journey on a physical phone (#109, ZHA-7854; #116, ZHA-7546).

### Fixed

- Bottom sheets, the chat composer and the MoM sheets keep their gap above the gesture pill and the three-button navigation bar instead of sitting on it, and add no extra space while the keyboard is open (#109, ZHA-7854).
- Android: the footer of sign-in and other form screens stays above the keyboard (#71, ZHA-7546).
- Chat: the thread no longer flickers when a message is sent or when the list is flung fast (#104, ZHA-7803).
- Calls: the app no longer crashes when a peer stops sharing their screen in a call (#105, ZHA-7832).

### Known gaps

- iOS below 26: the tab bar keeps its items on the home indicator edge, like UIKit; not checked on an iPhone (ZHA-7854).
- iOS: dialogs on screens that need a signed-in account are not yet proven on the simulator; that waits for iOS sign-in in CI (ZHA-7277, follow-up ZHA-7797).
## 0.6.0 - 2026-11-25

### Added

- Dialogs: every confirm, choice, text prompt and one-line message is drawn by the app in the Kaitech colours of the light or dark theme, the same on Android and iOS, instead of the system alert. Destructive confirms paint the confirm button red, a one-line message shows in the snackbar at the bottom, and the Android back button, a tap outside and Cancel all answer no (#101, ZHA-7789).
- Permissions: a card says what the camera, microphone or notifications are used for before the system prompt, and offers Settings when the system will not ask again (#101, ZHA-7789).

### Changed

- Lint rejects `Alert`, `ActionSheetIOS`, `ToastAndroid` and `Modal` from React Native in `src/`; a test fails for a native modal route that does not mount its own dialog layer (#101, ZHA-7789).
- E2E: `themed/dialogs.yaml` photographs the destructive confirm, the camera card and the snackbar in light and dark and asserts no system dialog is on screen (#101, ZHA-7789).

### Fixed

- CI: `maestro check-syntax` no longer races to unpack its dependencies when flows are checked in parallel (#101, ZHA-7789).

### Known gaps

- iOS: dialogs on screens that need a signed-in account are not yet proven on the simulator; that waits for iOS sign-in in CI (ZHA-7277, follow-up ZHA-7797).
- A snackbar raised while a dialog is open is drawn under the dialog's scrim.
- Still drawn by the system: the permission prompts, the photo, camera and file pickers, the share sheet, the biometric prompt of the app lock, the screen-capture consent and the sign-in browser tab.
- Calls: the app can crash when a peer stops sharing their screen in a group call (ZHA-7832).

## 0.5.3 - 2026-11-25

Not published: Release run 45588646628 built and checked every asset, but its last rows check waited behind other E2E runs after an emulator disconnect and a lab0 502 on the first attempt, so it was cancelled. 0.6.0, tagged after it, shipped these changes first.

### Fixed

- Chat: message bubbles are as wide as their text and at most 80% of the message lane on phones too, yours on the right and everyone else's on the left, like WhatsApp; a wrapped message used to fill the whole row because the 576 dp cap was wider than a phone. On tablets the lane stays centred at 720 dp, so the cap is still 576 dp (#103, ZHA-7809).

### Changed

- E2E: the rows cells post a short and a long message from each side of the test conversation, measure the bubbles against the lane, and delete them again (#103, ZHA-7809).
- E2E: group and channel calls are proved with two web peers on the phone en-US call cell (#88, ZHA-7721).
- E2E: a signed-in cell whose sign-in page never opens keeps a screenshot and the sign-in activity log (#97, ZHA-7771).

### Known gaps

- iOS: bubble widths are not verified on an iPhone or the simulator in this release (ZHA-7277).

## 0.5.2 - 2026-11-24

### Changed

- iOS: the Android-only `@expo/ui` is no longer linked into the iOS app, and the iOS JS bundle no longer carries its Compose views; the IPA is 1,705,526 bytes smaller than 0.5.0 (24623415 bytes), and the size baselines follow the trimmed build (#98, ZHA-7773).
- CI: the E2E `ios ipa size` job builds the release IPA and checks its size on pull requests that change native or bundler inputs or carry `measure-ios`, nightly and on full runs, so size growth shows in the pull request that caused it (#98, ZHA-7773).
- E2E: signed-in cells hold lab0 against a deploy while their flows run (#94, ZHA-7767).

### Fixed

- Chat: Mark as urgent is disabled once today's urgent quota is spent, as on the web, instead of leaving the message unsent (#93, ZHA-7439).
- E2E: the iOS simulator job runs again on macOS's bash 3.2; the lab0 hold from #94 stopped it before the first flow (#98, ZHA-7773).

## 0.5.1 - 2026-11-24

First published release with the changes of 0.5.0, which was tagged but never published: its Release run stopped at the iOS size gate.

### Changed

- Releases: the iOS IPA size baseline is the v0.5.0 measurement, 26328941 bytes; main had grown 14.9% over the old one before 0.5.0 (#96, ZHA-7730).

## 0.5.0 - 2026-11-24

Not published: Release run 45427529768 stopped at the iOS size gate (`ios.ipa_bytes` +15.1% on the old baseline, limit 15%), so no GitHub Release exists for this tag. These changes first shipped in 0.5.1.

### Added

- Android: Material 3 Expressive with the Kaitech seed: colour roles, navigation bar and rail, bottom sheets and controls (#50, ZHA-7471).
- iOS 26+: Liquid Glass tab bar, native form sheets and floating controls (#51, ZHA-7469).
- Chat: a Starred row lists starred messages and removes every star (#54, ZHA-7440).

### Changed

- Calls: one Call button; every call starts as voice and the camera and screen share are turned on inside it (#52, ZHA-7463).
- Chat, Discovery, MoM and Activity: one top bar with the title, Search and profile in a single row on Android and iOS; every pull to refresh shows its whole indicator (#90, ZHA-7730).
- Chat: sender names in the neutral ink colour and placeholder avatars in the web's six fills (#91, ZHA-7751).
- E2E: the signed-in cells use parallel test accounts and the call cells run next to the rows cells (#85, ZHA-7641; #86, ZHA-7463).
- E2E: the rows cells check the top bar, empty space and the pull-to-refresh indicator of every main tab (#90, ZHA-7730).
- Releases ship a changelog in `docs/changelog.md` and on the release page (#87, ZHA-7720).

### Fixed

- Rows: Undo hides as soon as its window closes and keeps the newer Undo when an earlier delete fails (#82, #84, ZHA-7439).
- Sheets (Android): sheet content stays within the window width (#89, ZHA-7439).
- E2E: iOS portrait cells skip the no-op rotation at flow start (#72, ZHA-7557).
- E2E: Android sign-in presses Enter again when the first press did not reach the database field, and types verbatim (#74, ZHA-7589; #81, ZHA-7629).
- E2E: flows wait for the closed form and the refreshed MoM board (#76, ZHA-7626; #77, ZHA-7628).
- E2E: the emulator and its system image install are retried until they unpack (#78, #79, ZHA-7631).
- E2E: the sign-in Custom Tab closes by its button and maestro-runner stays off Chrome DevTools (#80, ZHA-7633; #83, ZHA-7636).

### Known gaps

- E2E: the rows tablet cells fail on main when lab0 answers the Discovery panel with a server error (ZHA-7766).

## 0.4.1 - 2026-11-23

### Changed

- E2E: the signed-in rows cells keep the audio and media-recorder lines of logcat (#68, ZHA-7506).

### Fixed

- MoM (Android): the recording service binds without losing its connection (#68, ZHA-7506).
- E2E: leave the Android sign-in fields with Enter instead of hiding the keyboard (#69, ZHA-7533).
- E2E: the iOS Maestro driver keeps serving after an XCTest issue (#73, ZHA-7574).

## 0.4.0 - 2026-11-23

First published release with the changes of 0.3.1, which was tagged but never published.

### Added

- MoM: More menus, processing status and recording actions, matching web lab0 (#39, ZHA-7442).
- Discovery: every web Discovery screen and action in the app (#43, ZHA-7441).
- People, Calls and Search tabs matching web lab0 (#44, ZHA-7443).
- Chat: thread actions, composer extras, the New menu and Coworker cards (#45, ZHA-7440).
- Settings: add a passkey from the phone (#53, ZHA-7443).
- Calls: blur the background of the local camera (#61, ZHA-7443).

### Changed

- Settings: device sessions load 20 more per tap (#62, ZHA-7443).
- Documentation moved to English pages under `docs/`; the README is a summary (#49, ZHA-7472).
- CI: three workflows, `ci.yml`, `e2e.yml` and `release.yml` (#60, ZHA-7480).
- CI: E2E `android` mode, a per-cell test account lock and the iPhone simulator (#65, ZHA-7503).
- CI: caches are written only from `main` and each job reports hits; no AVD snapshot, iOS pods or release cache writes (#63, ZHA-7488; #64, #66, #67, ZHA-7494).
- CI: signed-in rows cells run one at a time across runs and close the test account's leftover activities (#57, #58, ZHA-7476).
- A shared local emulator launcher with GPU host and one slot for every agent (#46, ZHA-7462).

### Fixed

- Settings: Sign out everywhere stays reachable on long device lists (#47, ZHA-7443).
- Chat: a conversation list refresh asked during a load runs after it instead of being dropped (#58, ZHA-7476).

## 0.3.1 - 2026-11-22

Not published: Release run 45003139812 failed in four E2E cells (`e2e android en-US`, `e2e android id-ID`, `e2e android rows phone id-ID`, `e2e android rows tablet id-ID`), so no GitHub Release exists for this tag. These changes first shipped in 0.4.0.

### Added

- Profile: status text in Settings and in the direct chat header (#38, ZHA-7436).
- Activity and Settings matching web lab0 (#40, ZHA-7443).
- A long-press More sheet and swipe actions on every list (#41, ZHA-7438).
- Chat: the web message actions in one long-press sheet (#42, ZHA-7440).

## 0.3.0 - 2026-11-21

### Added

- Coworker: voice notes, video and files (#21, ZHA-7381).
- Calls: native picture-in-picture for video calls (#24, ZHA-7394).
- Chat: conversation notifications with mute, reply and bubbles (#25, ZHA-7392).
- Kaitech chat wallpaper pack (#27, ZHA-7410).
- Discovery: Coworker blocks drawn natively instead of raw JSON, then every block kind (#31, ZHA-7421; #34, ZHA-7426).
- Chat: Markdown in bubbles and a format bar in composers (#33, ZHA-7425).
- Settings: profile, photos everywhere and chat backgrounds (#36, ZHA-7411).

### Changed

- Theme: neutral palette with a ranked accent and per-person colours (#28, ZHA-7412).
- One Kaitech icon set in `src/ui/icons` replaces the Material-like sets (#29, ZHA-7407).
- Icon-first refinement from the design audit (#32, ZHA-7406).
- Chat: formatted bubbles are drawn with fewer native views (#35, ZHA-7425).
- CI: the iPad trial is built with the default sign-in server (#26, ZHA-7379).

### Fixed

- Push: calls ring over the lock screen and message previews are hidden while locked (#20, ZHA-7382).
- Calls: only the call screen shows over the keyguard (#23, ZHA-7391).
- Calls: remote video keeps playing on Android (#30, ZHA-7402).

## 0.2.3 - 2026-11-21

### Added

- Sign-in: one tap signs in to the default lab0 server (#18, ZHA-7379).

### Fixed

- E2E: the emulator reboots to apply the locale (#19, ZHA-7378).

## 0.2.2 - 2026-11-21

### Added

- Calls: share the screen and record calls from the phone (#15, ZHA-7358).

### Changed

- Sign-in uses `lab0.kaitech.io` as the link host (#17, ZHA-7373). From this release the release builds carry the sign-in link domain and Android push; the 0.2.0 and 0.2.1 release notes said both were missing.

## 0.2.1 - 2026-11-21

No app code changed since 0.2.0 (only the version in `app.json`).

### Added

- Release: an arm64-v8a APK beside the universal APK (#16, ZHA-7362).

### Known gaps

- Sign-in does not work in this build: it was built without a link domain (`KAITECH_LINK_HOST`).
- Android push is off in this build: it was built without `google-services.json`, so messages and rings show only while the app is open.

## 0.2.0 - 2026-11-21

### Added

- App shell: sign-in, server setup, app lock, English and Indonesian (#2, ZHA-7236).
- Chat: conversations, thread, offline send queue, voice notes and push (#9, ZHA-7238).
- Calls: voice and video calls over LiveKit for chats, groups and channels (#11, ZHA-7240).
- Discovery: programme home, Coworker, decision cards, evidence, Activity and search (#8, ZHA-7242).
- MoM: record meetings in the background, resumable upload, minutes, items and Final MoM (#12, ZHA-7243).

### Changed

- App: follows the device rotation on phones and tablets (#3, ZHA-7265).
- Release: the APK and IPA are checked from a draft release before it is published (#14, ZHA-7244).
- CI: phone and tablet in both orientations (#3, ZHA-7265); an x86_64 APK for E2E, native compile caches and a performance gate (#4, #5, ZHA-7285); the iPad simulator trial outside the main run (#7, ZHA-7334; #10, ZHA-7338); the universal APK size recorded after calls (#13, ZHA-7240).

### Fixed

- E2E: dismiss the keyboard on iOS without the back swipe (#6, ZHA-7236).

### Known gaps

- Sign-in does not work in this build: it was built without a link domain (`KAITECH_LINK_HOST`).
- Android push is off in this build: it was built without `google-services.json`, so messages and rings show only while the app is open.

## 0.1.0 - 2026-11-20

### Added

- Expo SDK 58 app scaffold with APK and IPA builds in GitHub Actions (#1, ZHA-7234).

### Known gaps

- A scaffold only: no sign-in and no features yet. The release notes record only the build commit, the non-store APK keystore and the unsigned IPA.
