## Composer as built

The app does not lay the chat composer out as the frames above draw it (add, a field with the placeholder, and the mic inside the field). Zhafron decided on 7 December 2026 (ZHA-9497) that the message input follows WhatsApp, because it reads better that way; [Design deviations](../figcraft-deviations.md) item 4 records it. Colours, type, radius, stroke and the 48 dp touch rule stay as the frames draw them; only the order of the composer's elements differs. A design check compares the composer of every frame on this page with this layout instead:

- frame **Composer**: (w fill, h hug); fill `surface`; stroke `line` 1 inside sides t1 r0 b0 l0; horizontal gap 2 padding 6 12 30 2 main min cross center
  - frame **Tombol add**: 48 x 48; icon `ikon/add` 24 x 24; fill `inkSoft`; opens the add sheet (Gallery, Camera, Document, Location, Poll, Audio, canned responses, send later, urgent)
  - frame **Kotak tulis**: 44 high (w fill, h hug up to 6 lines); fill `surface2`; radius 99; horizontal gap 0 padding 0 0 0 0 main min cross end
    - frame **Smiley button**: 44 x 44, touch area 48 x 48; icon `ikon/emoji` 24 x 24; fill `inkSoft`; opens the panel with the tabs Emoji, Stickers and GIFs on the tab used last; while the panel is open it is the keyboard button (icon `ikon/keyboard`)
    - text placeholder (w fill); `Kaitim/body` Plus Jakarta Sans 400 15/22; colour `inkFaint`
    - frame **Camera button**: 44 x 44, touch area 48 x 48; icon `ikon/camera` 24 x 24; fill `inkSoft`; a tap takes a photo or video, a hold opens the gallery; it folds to a 12 dp end padding in one step while the field holds any text, fading and scaling rather than animating the width, so the text gets the room without the field relaying out on every frame
  - frame **Mic or Send circle**: 48 x 48 circle, 6 dp right of the field; fill `primary`; icon `ikon/mic` 22 x 22 or `ikon/send` 20 x 20 in `onPrimary`; the mic while the field is empty (hold to record, slide up to lock, slide left to cancel), Send while it holds text or a staged file (hold for send later when the server offers it)
