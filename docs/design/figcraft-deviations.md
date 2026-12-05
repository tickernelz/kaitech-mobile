# Deviations from the Kaitim Android design

The design file `Kaitim-Android.figcraft` (sha256 `68a6ad735b2c91dcabf777241c963acf2c6db9a2f70134ff67a5094bffb97948`) is the source of truth for every phone screen ([screen specification](spec/README.md)). This page lists every place where the app knowingly differs from it, why, and how to bring the screen back to the design. Each entry was decided on ZHA-9313: items 1 to 9 on 5 December 2026 02:17 UTC, the screens from Search onwards on 5 December 05:48 UTC, both through Wira on Zhafron's standing rule for this task. Zhafron can reverse any entry on its own; most are one commit.

The rule behind the decisions: what the design draws is built exactly; an app feature the design does not draw stays when removing it would lose a function, or when the design's replacement has no data source in Odoo yet. A design element that needs data the server does not have is not built with placeholder data.

## Decided design items (ZHA-9313 items 1 to 9)

| # | Screen | What differs from the design | Why | How to reverse |
|---|---|---|---|---|
| 1 | Tab top bars | None: the profile avatar is gone from the bar as in the design. Settings opens from the gear on Kerja, on the client Beranda, and on Chat for chat-only accounts, so for team accounts it takes two taps from Beranda, Chat and Tugas instead of one. | The design has no avatar in the bar. | Put the avatar button back in `TopAppBar` actions (#306). |
| 2 | Theme, dark mode | `inkFaint` in dark mode is #9D95A8 instead of the design's #9A92A5. `danger` follows the design (#E89A94 with `onDanger`). | The design's #9A92A5 is 4.49:1 on `select`, under the 4.5:1 text minimum; #9D95A8 reaches it. | Drop `corrections.inkFaint` in `src/theme/tokens.ts`. |
| 3 | Chat list | None in the list: the Direct (Pribadi) chip and the Starred card are gone as in the design. Starred messages open from Search (two taps instead of one) for team accounts; chat-only accounts, which have no Search, keep the Starred card. | The design draws neither; Starred must stay reachable. | Revert de75553 (#310). |
| 4 | Chat composer | Emoji, stickers, GIF and camera moved into the add sheet (the design's composer has only add, field and mic); Send replaces the mic while there is text; holding Camera still opens the gallery. Emoji, camera and gallery each take one more tap. | The design has no emoji, camera or send button in the bar; the features stay. | Revert #311. |
| 5 | Beranda | The "link your WhatsApp number" morning-summary card moved to Settings, Notifications. The empty "nothing waiting" note stays although the design does not draw an empty state. | The card is a setting, not home content; an empty home needs a message. | Revert 435481a (#310). |
| 6 | Kerja | The Discovery module stays in the Files and data group. | The design's module list predates Discovery; removing it would hide the feature. | Remove the Discovery tile from `src/features/work/WorkScreen.tsx`. |
| 7 | Tugas | The Late/Today/Upcoming filter chips are gone as in the design; the Tasks/Tickets switch in the bar stays. The design's "Saya ikuti" segment and the Coworker suggestions section are not built. | Tickets have no other entry; "followed" tasks and Coworker suggestions need server data that does not exist. | Revert 2369423 (#310) for the chips; the missing parts need a server change first. |
| 8 | Settings | Still the app's settings list, not the design's structure. | Rebuilt in ZHA-9246. | - |
| 9 | Sign in | Still browser or QR sign-in, not the design's email, password and 2FA. | Rebuilt in ZHA-9247. | - |

## Kept features on redesigned screens

| Screen | What differs from the design | Why | How to reverse |
|---|---|---|---|
| Search (#313) | The "Ask Coworker: <words>" row, the Discovery and Meetings filters, and the Starred row in the empty state are not in the frame. The frame's Files filter is missing. | Asking Coworker and the extra filters are working features; the app has no file search to fill a Files filter. | Remove the row or filters in `src/features/search/SearchScreen.tsx`. |
| Notifications (#314) | "Mark all read" in the bar and the per-row "Mark read" tick stay; the filters are Chat/Records instead of the frame's "Needs action"/"Info"; approval notifications have no Approve/View buttons. | Marking read is a working feature; the Odoo inbox has no "needs action" flag and carries no approval actions. | Remove the buttons in `src/features/notifications/NotificationsScreen.tsx`; the filters and buttons need server data. |
| MoM list (#316) | The ⋮ menu, the status row, the Record button and the upload cards sit above the list. | Follow-ups, client organisation, the record lists and admin live behind the menu; the others show work in progress. | Remove them from `src/features/mom/MomHome.tsx`. |
| MoM meeting (#317) | Items carry a type chip next to the status; the tabs are Notes, Items, Transcript and Final instead of Decisions, Follow-ups and Transcript; the frame's bottom bar (Request revision, Share) is not built. | The type tells decisions from tasks in one list; revision requests go through the existing meeting menu. | Change the tabs and add the bar in `src/features/mom/MeetingView.tsx`. |
| MoM transcript (#318) | The "Edit transcript" button stays and the frame's note "corrections are made on the web" is not shown. | The app has a transcript editor. | Remove the button and add the note in `MeetingView.tsx`. |
| Recordings, Minutes, Removals (#319) | The search field and the count subtitle stay; uploads in progress are cards above the list instead of rows in it; the frame's programme chip and the failed row's "Try again" are not built. | Search is a working feature; the records API has no programme filter and no retry. | Remove the field in `src/features/mom/RecordsScreen.tsx`; the chip and retry need server support. |
| Live recording (#320) | The bar keeps minimise and discard with the meeting title and programme (the frame: back arrow, "Record meeting", meeting title under the timer); marker text stays editable. | Minimise keeps the recording running in the MoM tab; discard and marker notes are working features. | Change the header in `src/features/mom/RecorderScreen.tsx`. |
| Record or upload setup (#321) | Setup is a pushed screen instead of the frame's bottom sheet over Recordings; the new/held meeting switch and the Lark link stay; the frame's "Upload only over Wi-Fi" switch is not built. | A sheet would change how Back closes setup; uploads have no Wi-Fi-only setting. | Rebuild setup as a sheet in `src/features/mom/SetupScreen.tsx`; the switch needs an upload setting. |
| Task detail (Tugas · Detail) | Tapping a task opens the task action sheet (mark done, done and next, snooze, edit, open record, cancel) instead of the frame's detail page with checklist, comments and a comment field. | Odoo activities have no checklist or comment thread; the sheet keeps every action the page would offer. | Build a detail screen from `src/features/activity/ActivitySheet.tsx` once checklist and comment data exist. |
| New task (Tugas · Buat) | The sheet keeps the activity type chips, due-date chips with a date grid, and a note; it has no Urgency or List field. The sheet frame itself (handle, 22/28 title, 48 dp close) follows the design. | Odoo activities have a type and a note but no urgency or list. | Change the fields in `src/features/activity/ScheduleSheet.tsx`. |
| Offline and failed notes (#322) | A failed refresh (with Try again) and "Coworker is off" in a thread stay warn notes. | The design draws only the offline state, which follows it. | - |

## For the release changelog

The R1 release section (ZHA-9255) carries these lines under Known gaps, each naming its pull request:

- Some screens keep app features the Kaitim design does not draw, and a few design elements are not built because the server has no data for them yet; every case, its reason and how to reverse it is listed in [Deviations from the Kaitim Android design](design/figcraft-deviations.md) (ZHA-9313).
- Not built yet for lack of server data: the "Saya ikuti" segment and Coworker suggestions on Tugas (#310), the Files search filter (#313), "Needs action"/"Info" filters and Approve/View on notifications (#314), the programme chip and "Try again" on Recordings (#319), and "Upload only over Wi-Fi" (#321) (ZHA-9313).
- Settings and sign-in still use the app's earlier layout; they are rebuilt in ZHA-9246 and ZHA-9247.
- The redesigned screens were checked by tests and CI only; they are on the Mblu 21 check list in ZHA-9319 because the test phone was away.
