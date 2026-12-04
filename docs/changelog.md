# Changelog

Every release of Kaitech Mobile, newest first. Each version has one section, `## X.Y.Z - YYYY-MM-DD` (the day its tag was pushed, UTC), with the groups Added, Changed, Fixed and Known gaps; a group with nothing in it is left out. Every line names its pull request and task. The Release workflow copies the section into the body of the GitHub Release and stops a tag that has no section here. How to cut a release: [Releases](releases.md#cutting-a-release).

## 0.30.0 - 2026-12-04

### Added

- Flow cards in the Coworker chat, the phone side of the lab0 flow chat cards. When the Coworker proposes a new flow, a change, an import, a lock or a PDF export, its reply shows one card instead of raw data: the flow's name, status, version and counts, the Coworker's own sentence, the changes it proposes, and a preview of the lanes with numbered steps that zooms with a pinch or a double tap. The buttons are the ones the server allows (Apply or Import, Apply to the latest version, Lock version N, Undo or Unlock, Not now) and each one acts on lab0 and redraws the card from its answer; Change sends your words back to the Coworker, Open the flow opens the flow screen, and Share PDF hands the A3 export to the Android share sheet. A refused press, a version conflict, an empty flow, a card you may not read and a server that cannot be reached each say what happened in place. On the Mblu 21, through the Coworker chat, a new flow was applied (112 s), a change applied and undone (121 s), an export shared (97 s), a PDF sent to the Coworker imported into a flow of 2 lanes and 9 steps (99 s, the press itself 20 s), and a lock card shown to an account that is not an approver (109 s) (#284, ZHA-9150).

### Known gaps

- Locking from a lock card has not run on a phone with an approver account; the phone's account is not an approver of the test flow, so the card named the approvers and offered only Not now (#284, ZHA-9150).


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
[[omp-fabric:truncated]] {"tool":"read","partial":true,"reasons":["byteBudget"],"totalBytes":103463,"deliveredBytes":51133,"continue":null,"note":"A single line exceeded the host per-read byte budget and no read selector continues a partial line; split the file (omp.bash with fold or split) and read the pieces."}
