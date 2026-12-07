# Design quality

Measurable rules for how every screen of the app looks and feels. A reviewer checks a change against this page; the audit of each screen (ZHA-8110, stage 2) reports a finding as a broken rule from here; the regression guard (stage 4) turns the rules marked **lint** into checks. Comfort (touch size, spacing, steps, legibility) and beauty count the same: a rule never trades one for the other.

The tokens in `src/theme` stay the source of truth. This page names their values, adds the rules the tokens do not carry, and says which literal values are allowed outside them. A token changes only when a measurement shows the token itself causes the problem; the cases found so far are under [Contrast](#contrast) and [Colour roles](#colour-roles).

Units are dp (Android) and pt (iOS); one number is used for both unless a row says otherwise. "Mblu 21" is the test phone (Android, 720 by 1640 px). Its density is 1.75 px per dp, measured from a 48 dp `Avatar` that is 81 to 82 px tall in a 702 px wide screenshot (1.70 px per dp at that scale). `StyleSheet.hairlineWidth` is one physical pixel there, 0.57 dp.

## References

Every value below names where it comes from. Zhafron's screenshots win over the other references; when he sends screenshots of apps he finds tidy, they replace a value here in the same PR that adds them.

| Id | Source | What it shows |
|---|---|---|
| Z1 | ZHA-6382 attachment `6c51fc02` (28 Nov, Zhafron's phone) | WhatsApp chat list, light |
| Z2 | ZHA-6382 attachment `a072fcbc` (28 Nov) | WhatsApp chat list with filter chips and archive row, light |
| Z3 | ZHA-6382 attachment `bd04be99` (28 Nov) | Kaitech chat list, dark, with Tiket and Berbintang rows |
| Z4 | ZHA-6382 attachment `c731025c` (28 Nov) | Kaitech chat list, dark, Berbintang only |
| Z5 | ZHA-6382 attachment `4a9210cc` (28 Nov) | crop of Z3: chips, Tiket and Berbintang cards |
| Z6 | ZHA-6382 attachment `6dc1e82c` (28 Nov) | Kaitech Coworker thread, dark, bubbles and ticket card |
| Z7 | ZHA-6382 attachment `e58a6d54` (21 Nov) | Telegram channel comments, dark: bubbles, avatars, composer |
| Z8 | ZHA-6382 attachment `9dcf21be` (24 Nov) | Kaitech chat list, light, refresh pill and nav bar |
| Z9 | ZHA-6382 attachment `aba882ba` (27 Nov) | Kaitech call control pill |
| S | Signal Android `app/src/main/res/values/dimens.xml` and `layout/conversation_list_item_view.xml` at `2dd5703` | list, bubble and control dimensions |
| T | Telegram Android `DialogCell.java`, `SharedConfig.java`, `Theme.java` at `21f7d10` | list row and bubble dimensions |
| M3 | Material 3 specification (m3.material.io): elevation, state layers, chips, FAB, navigation bar | Android platform values |
| W | WCAG 2.2: 1.4.3 (text contrast), 1.4.11 (non-text contrast), 2.5.8 (target size) | accessibility floors |

Pixel values from Z-images were measured with Pillow on the original JPEGs at 1.70 px per dp (the scale above). WhatsApp, Telegram and Signal were not captured on the Mblu 21 for this page: the phone lock was held by other runs. Z1, Z2 and Z7 come from Zhafron's own phone of the same size, so they stand in for them.

## Spacing

| Rule | Value | Reference |
|---|---|---|
| Spacing scale | 4, 8, 12, 16, 24, 32, 40 (`space.xs` to `space.xxxl`); 2 for optical nudges inside one control (icon to label, badge to edge) | tokens; S uses 4, 8, 12, 16 for list and bubble padding |
| Gap above the gesture pill or the navigation buttons | the system inset **plus** the control's own gap, never the larger of the two: 8 under the composer, the emoji panel tabs and the tab capsule, 16 under sheets, the FAB, the rail and screen footers; dropped while the keyboard covers the bar | ZHA-7854, ZHA-8184; **lint** `design/bottom-inset` |
| Screen edge inset | 16 | S `conversation_individual_left_gutter` and `dsl_settings_gutter` 16dp; Z2 WhatsApp is tighter, avatars 21 px (12 dp) from the edge |
| Gap between related items (icon and its label, chips in a row) | 8 | M3 chips; Z2 WhatsApp chip gap 12 px (7 dp) |
| Gap between groups (section to section) | 24 | M3 |
| List row text inset | 16 + avatar + 12 = 76 with a 48 avatar; separators start at the text, not at the edge. The Chat list uses the Kaitim row: 16 + 40 + 12 = 68, 64 dp tall, no separators (ZHA-9243) | Z2 (74 dp), T (72), Kaitim frame "Chat · Daftar" |
| **lint** | padding, margin and gap use `space.*`, 2 or 0; any other literal is a finding (`spacing-literal`); `spacing-off-scale` counts the literals whose value is also off the scale | |

## Radius

| Rule | Value | Reference |
|---|---|---|
| Radius scale (both platforms) | `sm` 6, `md` 8, `card` 10, `field` 10, `fab` 16, `sheet` 28, `pill` 999 | tokens; the Kaitim design components on the Sistem page: card, button, field, filter chip and tile 10, segment 8, FAB 16, sheet top 28, tab indicator, status chip and switch full (ZHA-9236) |
| Inline code and small marks inside text | 4 | M3 extra-small; form fields use `field`, see [Shape](#shape) |
| Circles and capsules | `radius.pill`, or exactly half the element's size | |
| Message bubble | `card` 10 | S `message_corner_radius` 18, T `bubbleRadius` 17; 16 is inside that band |
| Nested shapes | inner radius = outer radius minus the padding between them, floored at `sm` | M3 |
| **lint** | a border radius literal must be on the scale or half the element's `width`/`height` | |

## Shape and colour language

Kaitech Teduh (ZHA-9236, from the Kaitim Android design file) replaces the capsule family below wherever the two differ: the tab bar is a flat bar with pill indicators, buttons, chips, fields and cards use `radius.card` 10, the FAB is a solid primary rectangle with 16 dp corners and a label, and nothing is glass: since ZHA-9313 the composer is solid too and `GlassCapsule`, `glassMaterial` and the glass tokens are gone. The rest of this section is the retired family, kept as the record of what Zhafron approved before the design file arrived; none of its glass rules apply to the app now. It was taken from the three pieces Zhafron approved on 28 Nov 2026 (ZHA-8126): the glass capsule tab bar, the pills, and the chat composer capsule. Those three keep their shape and colours; every other control follows them. Before this section the FAB was the only floating control with corners, and the send, mic and FAB buttons were the only solid `#441D65` / `#9358C7` fills next to translucent glass; Zhafron flagged both the shape and the purple.

### Shape

| Rule | Value | Reference |
|---|---|---|
| Control: anything pressed that is not a content item (buttons, icon buttons, chips, segments, FAB, send, mic, call controls) | circle or full capsule: `radius.pill`, or half the element's size | tab bar, pills, composer |
| Single-line search and message inputs | capsule, `radius.pill`; search 48 high, composer 44 | composer (`pill.composer`); Z2 WhatsApp search 48 |
| Form text field (floating label, may wrap) | `radius.field` 14 on both platforms | replaces the M3 outlined field's 4: a 4 dp field was the last near-square control |
| Content containers | rounded rectangle on the scale: `md` for media and rows nested in a card, `card` 16 for cards and bubbles, `sheet` 28 for sheets and dialogs | M3 shape scale |
| Floating layer: anything drawn above scrolling content that is not a sheet or dialog (tab bar, composer, FAB, undo bar, format bar, lock pill, hints, call controls) | capsule or circle, never a rounded rectangle | |
| Press morph (Android) | `Button.android.tsx` may shrink its capsule to `md` while pressed and return on release; no other control changes shape | M3 Expressive buttons offer round and square shapes (m3.material.io/components/buttons, "M3 Expressive update") |
| FAB | circle 56 on both platforms | deviation from M3, below |
| Switch (Android) | M3 switch: track 52 x 32 capsule with a 2 dp edge; off: thumb 16 in `outline` on a `surfaceVariant` track edged in `outline`; on: thumb 24 in `onPrimary` on `primary`. The row around it is the touch target. iOS keeps the system switch with a `primary` track | M3 switch; `src/ui/Switch.android.tsx`; ZHA-8169 (the off thumb in `surface` vanished on a dark card) |

The M3 FAB keeps a rounded-square container (m3.material.io/components/floating-action-button). Here it sits right above a glass capsule, so it follows the capsule family instead: a circle of the same glass. M3 Expressive offers round as one of its two button shapes, so the circle stays inside Material's own vocabulary, but it is a deviation from the FAB component and is recorded as one.

### Material

| Rule | Value | Reference |
|---|---|---|
| Floating controls | the composer's glass: `GlassCapsule` with `useGlassShadow`; lock pill `thick`, composer buttons the composer's own thickness; the FAB is solid primary | `Controls.tsx`, `Fab.tsx` |
| Solid fallback | under Reduce Transparency or high contrast `GlassCapsule` draws its `solid` style: `surfaceContainer` (Android) or `surface` (iOS) with the same 1 dp glass edge (`glassMaterial(...).edge`), so high contrast never gets a weaker edge than glass; never a coloured fill | `glass.ts` |
| Glass edge | `stroke.thin` in `lineStrong` on both platforms: 1.56 light / 2.12 dark against `canvas`, 1.18 / 1.56 against the glass body. `line` (Android before ZHA-8169) was 1.11 against the dark body, so the tab bar and FAB had no visible edge | `glassMaterial.ts` |
| Glass inside glass | not allowed: a control inside a glass capsule is an icon on that capsule, not a second blur | |
| A new blur layer | only with a before and after `dumpsys gfxinfo` sample of the screen that gains it, numbers in the issue before merge | each blur layer re-renders what is behind it |

### Colour roles

Android uses the Material 3 roles generated from the seed `#441D65` (`src/theme/materialSeed.ts`) instead of overriding them with the brand purple. iOS uses one tint for every accent, as UIKit's `tintColor` does. The surface, select and line roles stay on the Kaitech tokens, because the approved tab bar and pills are drawn with them.

| Emphasis | Used for | Android light / dark | iOS light / dark |
|---|---|---|---|
| Selected | tab, chip, segment or toggle that is on; selected row | `select` `#EDE7F5` / `#2D2739` with `selectInk` (the M3 `secondaryContainer` slot); a chip, segment, day or choice also draws a 2 dp `focus` outline (`choiceLook` in `src/ui/pill.ts`), and so does a fixed-size cell or icon tab such as an emoji, reaction or sticker source (`selectedLook`, inside its own box so the size stays), since `select` alone is 1.10 to 1.33 against `canvas` and `surface` | same tokens |
| Accent, no fill | FAB icon, links, active icons, progress, spinner, slider, radio dot | `primary` `#705289` / `#DDB9F8` | tint `#5F2E91` / `#C4A8EE` |
| Commit, filled | the one action that sends or confirms: send, send voice, held recording, filled `Button`; unread count badges | `primary` fill, `onPrimary` `#FFFFFF` / `#3F2358` | tint fill, `#FFFFFF` / `#151418` |
| Idle control on glass | mic, camera, emoji, attach, call toggles that are off | `inkSoft` (`onSurfaceVariant`) | `inkSoft` |
| Destructive | decline, delete, active recording, error badges | text on a fill: `dangerInk` `#B91C1E` / `#FF9E96` (`material.error`) with `onError` `#FFFFFF` / `#100F11`; icon only: `danger` `#E5383B` / `#F75D59` with a white icon | same tokens |
| Brand | wordmark, splash, launcher and notification icon only | `#441D65`, `brandGradient` | same |

| Rule | Value | Reference |
|---|---|---|
| Tokens | `colors.primary`, `onPrimary` and `primaryPressed` become per-platform pairs. Android: `#705289` / `#DDB9F8`, `onPrimary` `#FFFFFF` / `#3F2358`, pressed `#7E6395` / `#CDAAE8` (the `onPrimary` state layer at 10%). iOS: `#5F2E91` / `#C4A8EE`, `onPrimary` `#FFFFFF` / `#151418`, pressed equal to the tint (iOS press is opacity 0.8). On Android `link` equals `primary`; on iOS `link` already is the tint. `material.ts` takes `primary`, `onPrimary`, `primaryContainer`, `onPrimaryContainer`, `inversePrimary` and `surfaceTint` from `seedPalettes` | ZHA-8126 |
| `onDanger`, `onFill` | `onDanger` `#FFFFFF` / `#2A1012`: text and icons on a `danger` or `dangerInk` fill (badges, decline, hang up, recording). `onFill` is white: icons on `ok` fills. Avatars without a photo use a band and its ink (`avatarTint`, ZHA-9243). Text and spinners over photos and video use `onStage` | ZHA-8127 |
| Text on a see-through `primary` tint (heatmap cells) | ink or `onPrimary`, whichever contrasts more with the tint blended on `surface`; tint steps 0.12, 0.25, 0.4, 0.75, 0.9, 1 keep 4.5:1 on `canvas`, `surface` and `surface2` on both platforms | `heatFill` in `kt/ui.tsx`, `palette.test.ts` |
| `onPrimary` | only on a `primary` fill; text on a destructive fill is `onError` on `dangerInk` on both platforms, see [Contrast](#contrast) | dark `onPrimary` is no longer white |
| Filled accents per region | a region is the screen body, or one floating layer (composer, tab bar, FAB, call controls); at rest each region holds at most one control filled with `primary`. Not counted: count badges, progress and slider fills, a filled `Button` in a sheet or dialog footer. Selected chips, segments, days and indicators are `select`, never `primary`. The composer shows send only while there is something to send | Zhafron 28 Nov: solid purple next to glass reads heavy |
| Solid purple bands | no `primary` fill taller than 48 or wider than half the screen behind text, apart from a filled `Button` (table headers, banners, section bars); use `surface2` or `select` | |

Contrast of the roles, from the WCAG formula on the tokens. Glass is the `glass` token `#D5D1DF` / `#343238`; the real backdrop moves with the content behind it, so the Mblu 21 screenshots are the final check.

| Pair | Android light / dark | iOS light / dark | Floor |
|---|---|---|---|
| `onPrimary` on `primary` (send icon) | 6.45 / 7.77 | 9.19 / 8.89 | 4.5 for labels, 3 for icons |
| `onPrimary` on pressed | 5.11 / 6.60 | 5.71 / 6.17 (whole control at opacity 0.8 over glass; fill against glass 4.10 / 4.51) | 3 |
| `primary` against glass (send circle, FAB icon) | 4.30 / 7.45 | 6.13 / 6.14 | 3 |
| `primary` on `canvas` | 5.87 / 11.26 | 8.36 / 9.27 | 4.5 as text |
| `primary` on `surface`, `surface2` | 6.45, 5.61 / 10.09, 8.74 | 9.19, 8.00 / 8.31, 7.19 | 4.5 as text |
| `primary` on `select` | 5.33 / 8.47 | 7.59 / 6.97 | 3 |
| `inkSoft` on glass (idle icons) | 5.05 / 6.17 | same | 3 |
| `selectInk` on `select` | 13.46 / 12.06 | same | 4.5 |
| `onError` on `dangerInk` (destructive text on a fill) | 6.47 / 9.63 | same | 4.5 |
| `onDanger` on `danger` (icons and counts on a danger fill) | 7.26 / 8.03 | same | 4.5 |
| Before: `#441D65` / `#9358C7` against glass | 8.71 / 2.69 | same | dark failed 3:1 |

### Composer and FAB

| Element | Both platforms, colours per the role table |
|---|---|
| FAB | glass circle 56, accent icon 24, `useGlassShadow('thick')`; position unchanged (`space.lg` above the tab bar) |
| Mic, nothing to send | filled `primary` circle 48 outside the field, `onPrimary` icon 22: the composer's one accent at rest (ZHA-9497, WhatsApp layout) |
| Send, text or attachment staged | the same filled `primary` circle 48, `onPrimary` icon 20; mic and send cross-fade on it |
| Smiley and camera in the field | bare `inkSoft` icons 24 on 44 dp buttons inside the `surface2` field, 48 dp touch area; the camera folds away while the field holds text |
| Held recording | the circle grows to 72 filled `primary`; level ring `primary` at 18% |
| Lock pill and short hint | glass capsule (`thick`), not `surface` with a border |

## Line width

| Rule | Value | Reference |
|---|---|---|
| Border on any curved edge (radius above 0): cards, chips, bubbles, pills, fields | `stroke.thin` (1 dp rounded to the pixel, 2 px on the Mblu 21), never a one-pixel line | Z2: WhatsApp's unselected chip outline is 2 px at 1.70 px per dp (about 1 dp) and reads smooth; Z3: the Kaitech Tiket card outline is a single pixel (row 283 of `bd04be99`, one pixel at `#323136` between two background pixels), which aliases on the curve; ZHA-8109 moved every curved border to `stroke.thin` and proved it on the Mblu 21 |
| Straight full-width divider (list separators, app bar bottom) | `stroke.hairline` (one pixel) allowed | S and T draw 1 px separators |
| Selected, focused or error outline | 2 | M3 outlined text field; `TextField.android.tsx` |
| Keyboard focus ring | 3, offset 2 | M3 focus indicator; `NavRail.android.tsx` |
| Badge edge against the bar | 2 | `TabBadge.tsx` |
| **lint** | `StyleSheet.hairlineWidth` outside `src/theme`, or `stroke.hairline` in a style object that also sets a border radius, fails lint (`no-restricted-syntax`, ZHA-8109) | |

## Typography

Text goes through `<Text variant>` (`src/ui/Text.tsx`); `type` in `src/theme/index.ts` holds two scales.

| Variant | Android size / line height | iOS size / line height | Use |
|---|---|---|---|
| display | 32 / 40 | 34 / 40 | screen title (Chat, Discovery) |
| title | 22 / 28 | 22 / 28 | sheet and dialog title |
| headline | 16 / 24, 600 | 17 / 22, 600 | list row name |
| body | 16 / 24 | 16 / 22 | message text, form values |
| callout | 14 / 20 | 15 / 20 | list preview, secondary lines |
| footnote | 12 / 16 | 13 / 18 | time, meta |
| label | 12 / 16, 500 | 12 / 16, 600 | chips, buttons, badges |

| Rule | Value | Reference |
|---|---|---|
| Body and message text | 16 | S `conversation_item_body_text_size` 16sp; T `SharedConfig.fontSize` 16, list message 16 |
| List row name | 16 to 17 | T `dialogs_namePaint` 17 |
| Time and meta | 12 | S date 12sp; T `dialogs_timePaint` 12 |
| Smallest text | 11 (badge counts only, M3 label small); nothing smaller | M3 |
| Line height | from the variant; a literal must be one of the token line heights (16, 18, 20, 22, 24, 28, 40) or 1.18 to 1.5 times its font size | the token range: iOS display 40/34 = 1.18 to Android body 24/16 = 1.5 |
| Emoji and recorder digits | 28, 32, 48, 64 allowed as display sizes for glyphs that are not words | `EmojiPicker`, `RecorderScreen` |
| Font scale | every text row survives system font scale 2.0: rows use `minHeight`, never a fixed `height` around text; see [Font and display scale](#font-and-display-scale) | ZHA-8110 audit asks for one 2.0 sample per screen |
| Weights | 400, 500, 600 for system text; Plus Jakarta Sans 600 to 800 only in display and title | `brandFaces` |
| **lint** | `fontSize` literals outside `src/theme` must be on the scale above; `lineHeight` literals follow the line height row | |

## Font and display scale

The app follows the phone's font size (Android `font_scale` up to 2.0, iOS Dynamic Type) and display size (Android `wm density`). Every screen stays usable at any combination of them, down to a 320 dp wide window. `scripts/e2e-scale.mjs` checks this on a device ([E2E: Font and display scale](e2e.md#font-and-display-scale)).

| Text | Rule | Where |
|---|---|---|
| Reading text: messages, task and document titles, previews, forms | follows the user's scale with no `maxFontSizeMultiplier`; a one-line row becomes two lines once `fontScale > 1` (`useOneLineUntilScaled`) | rows, `GroupRow`, `PushHeader` |
| Control labels: segments, swipe actions, field labels, the FAB, tab labels | capped at 1.3 (`maxFontSizeMultiplier={1.3}`); a label that can lose its meaning when cut wraps to a second line (`numberOfLines={2}`) instead of an ellipsis, or sits in a row that scrolls | `Segmented`, `RowActions`, `PickField`, `Fab`, `NavBar` |
| Counts and initials inside a fixed glyph: unread badges, avatars | capped at 1.2 (1.4 on the unread count of a Chat row), and the badge grows with its text (`minHeight`, `minWidth`) instead of clipping it | `TabBadge`, Work tile badge, `JumpToLatest`; `chatRow.badge` in `ConversationList`, `KaiBotRow` |

| Layout | Rule |
|---|---|
| Height around text | `minHeight`, never `height`, on any view whose child is text (badges, chips, pills) |
| Bottom of a list under a FAB | the FAB stays 56 dp tall at any scale: its label is one line capped at 1.3, which fits the 56 dp press. Lists reserve `fabClearance` (56 dp plus 16 dp above and below, `src/ui/fabSpace.ts`) on top of the tab bar and bottom inset |
| Touch target | the pressable itself is 48 dp where a neighbour or the screen edge could cut a `hitSlop` (Home section links, the task check); the visible shape may stay smaller |

## Surfaces and elevation

| Layer | Light / dark | Elevation (Android) | Reference |
|---|---|---|---|
| canvas (screen background) | `#F3F1F6` / `#17131E` | 0 | Teduh tokens |
| surface (cards, sheets, bubbles from others) | `#FBFAFC` / `#1F1A27` | 0; separation by tone and a 1 dp `line` border | M3 level 0 to 1 |
| surface2 (chips, wells, pressed rows) | `#ECE9F0` / `#2A2433` | 0 | Teduh tokens |
| navigation bar | `surface` with a 1 dp `line` top edge | 0 | Kaitim design; `NavBar.tsx` |
| FAB | `primary` | 3 | `Fab.tsx` |
| bottom sheet | surface plus scrim | 1 | M3 |
| dialog | surface plus scrim | 6 | M3 level 3 |
| scrim | `#2A213466` / `#00000080` | | Teduh tokens |

| Rule | Value | Reference |
|---|---|---|
| Allowed elevations | 0, 1, 3, 6, 8, 12 | M3 levels 0 to 5 |
| Stacking order | `zIndex`, not elevation; elevation above 12 draws a heavy shadow on Android | |
| Adjacent surfaces | each step differs by at least 1.10:1 luminance in both themes, or carries a full 1 dp `line` edge where the Kaitim design keeps the two tones close | Teduh (ZHA-9236): canvas to surface 1.08 / 1.08 (the design separates a card by its 10 dp corner and 1 dp `line` edge, not by tone), surface to surface2 1.15 / 1.13 |
| iOS shadow | one recipe: `0 6 20 -4`, black at 18% light / 45% dark | `glassMaterial.ts`; the removed pill tab bar used a second recipe (0, 6, blur 16, 12% / 45%) |
| Cards | a card only where the item is a separate object; never a card inside a card; no coloured stripe on one side | ZHA-8110 design rules |
| **lint** | elevation literals off the levels; colour literals outside `src/theme` except the wallpaper and icon mask files | |

## Icons

The in-house set in `src/ui/icons` is the only icon source ([Development](development.md#icons-and-splash)).

| Rule | Value | Reference |
|---|---|---|
| Optical sizes | 16, 20, 24, 32; 48 only for empty-state art | icon spec; `strokeFor` |
| Stroke | 2.25 at 16, 2.1 at 20, 2 at 24, 1.75 at 32; butt caps, miter joins | `glyphs.ts` |
| Selected state | the `fill` variant, never a colour change alone | icon spec, `line` and `fill` variants |
| Icon in a control | 24 in a 40 visible, 48 reach button; 20 in chips and rows | M3 icon button |
| Colour | `ink` or `inkSoft` on surfaces; `primary` only for an active state | |
| **lint** | an `Icon` size literal must be one of the optical sizes | |

## Press, focus and disabled

| Rule | Value | Reference |
|---|---|---|
| Android press | ripple from `src/ui/Pressable`, ink at 10% (`1A`), its radius bounded to the shape: half the smaller side, half the `minHeight` of a pill, otherwise 24 dp, so it ends as a circle inside the curve | M3 pressed state layer 10%; ZHA-8109 (square ripple on round controls; a ripple clipped with `overflow: 'hidden'` cost 7.1% janky frames in the thread scroll, see `docs/architecture.md`) |
| iOS press | opacity 0.8 | most used value in the code today (4 of 13); one value replaces 0.7, 0.75, 0.85 |
| Hover and focus state layer | 8% and 10% | M3 |
| Disabled | content and container keep their colours at 0.38 opacity (`disabledOpacity`), no ripple, `accessibilityState.disabled`; a disabled button never turns into a grey slab | M3; `Button`, `IconButton.android.tsx`, `Switch.android.tsx` |
| Keyboard focus | 3 dp ring in `focus` | M3 |
| **lint** | `Pressable` and the `Touchable*` controls come from `src/ui/Pressable`, never from `react-native`; an explicit `android_ripple` replaces the bounded one, so on a style with a radius it needs a `radius`, `borderless: true` or `overflow: 'hidden'` on that style | |

## Motion

| Rule | Value | Reference |
|---|---|---|
| Durations | `quick` 120 (press feedback, small fades), `base` 180 (chips, toggles), `slow` 240 (sheets, panels), `axis` 300 (screen push), `hero` 320 (shared element) | `motion.ts` |
| Exit | no longer than the matching enter; `easing.exit` | M3 |
| Enter | `easing.standard` or `easing.expo`; no bounce or elastic | `motion.ts` |
| Springs | `spring.*` only; damping ratio 0.6 to 1 | `motion.ts` |
| Loops (pulse, recording) | 600 per half cycle, only while something is live | `Controls.tsx`, `states.tsx` |
| Reduced motion | every animation goes through `useMotion` or `useReduceMotion` and is skipped, content visible at rest | `motion.ts`: Reanimated `entering` never finishes under reduced motion and left content at opacity 0 |
| **lint** | a `duration` literal must be on the scale above | |

## Empty, loading, error and offline

| State | Rule | Reference |
|---|---|---|
| Empty | 48 icon in `inkFaint`, one line in `headline`, one optional line in `callout` `inkSoft`, one optional action; centred, 32 from the top of the list area | decision for this standard; the audit checks every empty screen against it |
| Loading a list | skeleton rows with the real row height; a spinner only inside a sheet or an inline load-more | `GifTab`, `StickerTab` skeletons |
| Spinner | `ActivityIndicator` in `primary`, small (20) inline, large (36) for a whole sheet | 29 call sites in 25 files use this today |
| Error | `Banner` with `dangerBand` / `dangerInk`, icon 20, the cause in plain words and a retry action | `Banner.tsx` has warn and info tones; danger is the missing tone |
| Offline | `Banner` warn tone, `cloudOff` icon, the queued count | `ConversationList.tsx` |
| Pull to refresh | `Refresh` from `src/ui/Refresh` | lint rule in `eslint.config.js` |

## Light and dark parity

| Rule | Value |
|---|---|
| Colours | every colour comes from a token pair; no literal |
| Review | every changed screen is shown in light and dark, same scene, same data |
| Depth | in dark, depth comes from the surface tone step, not from shadow; a shadow kept in dark uses at least 0.45 opacity or it disappears |
| Images and avatars | the same in both themes; outlines around images use `line` |

## Contrast

Ratios from `node scripts/design-quality.mjs --contrast` on the tokens (light / dark).

| Rule | Value | Reference |
|---|---|---|
| Text | 4.5:1 against its background; 3:1 for text of 18 and up or 14 bold | W 1.4.3 |
| Icons, input outlines, focus rings, selected indicators | 3:1 | W 1.4.11 |
| Decorative separators and card outlines | no minimum; the item's own text identifies it | W 1.4.11 |
| `primary` as text | allowed on both platforms with the [Colour roles](#colour-roles) tokens: 5.61 and up light, 7.19 and up dark against the surfaces; `link` equals `primary` on both | measured |
| `inkFaint` | lowest text token: 4.89 on `surface2` dark, keep it for meta only | measured |

Anything on a `danger` fill (call decline, hang up, record, tab and tile badges) uses `onDanger`, the design's pair for it: 7.26:1 light and 8.03:1 dark. Dark `danger` is the design value `#E89A94`; white on it would be 2.21:1. A count on a destructive fill, such as the activity tab badge, is `onDanger` on `dangerInk` on both platforms (6.47 light, 9.63 dark).

## Touch targets

| Rule | Value | Reference |
|---|---|---|
| Reach | 48 on both platforms (`touch.min`); the visible shape may be smaller, `hitSlop` or `reach()` makes up the rest | M3; the design brief of ZHA-9236; W 2.5.8 floor 24 |
| Space between targets | 8, or their reaches must not overlap | M3 |
| Chips | 32 to 36 visible, reach to 48 | M3 filter chip 32; Z2 WhatsApp chips 31 to 32 dp; ours are 36 (`chipHeight`), which passes; the reach goes to 48 through `touchTarget` |
| List rows | 72 minimum for two-line rows | Z1 WhatsApp row pitch 130 px = 76 dp; T `heightDefault` 70 plus separator; ours 76 |
| Search field | 48 | Z2 WhatsApp 48 dp |
| FAB | 56, circle | Z1 WhatsApp 55 dp; ours 56 (Z3); shape in [Shape](#shape) |

`touchTarget` in `src/ui/touch.ts` reads `touch.min` (48) from the theme on both platforms since ZHA-9236, so `reach()`, `reachBelow()` and every control sized by `touchTarget` reach 48; until then it was 44 and only the composer panel tabs and chips took 48 through `platformReach`, which is gone (ZHA-8171).

`hitSlop` is not a reliable reach next to an edge or a sibling. Measured by tapping on the Mblu 21 (ZHA-8448): the 28 dp remove button of the caption strip with `reach(28)` answered only on about 28 x 35 dp, because the strip's `ScrollView` cut the slop above and beside it and taps in the slop on the tile side went to the tile. When a reach would cross a clipping ancestor or overlap a sibling, make the `Pressable` itself `touchTarget` square and draw the smaller shape inside it, as `CaptionStrip` does.

## Measured today

Counts on `main` at `7622ffe`, from

```bash
node scripts/design-quality.mjs          # counts per rule and message
node scripts/design-quality.mjs --list   # every hit as rule, file:line, message
node scripts/design-quality.mjs --contrast
```

The script runs the lint rules of `lint/design.js` over `src` (`src/theme` excluded) with their exceptions switched off, so the counts and the lint guard come from one implementation. It is static: a value passed through a variable is not seen, and `design/ripple` reads only the style written on the Pressable and the `StyleSheet.create` sheets of the same file.

| Rule | Message | Count | Meaning |
|---|---|---|---|
| design/spacing | literal | 15 | padding, margin or gap literal on the scale, written as a number instead of `space.*` |
| design/spacing | offScale | 4 | padding, margin or gap literal off the spacing scale (1, 30); the scale took the design file's 3, 5, 6, 10, 14, 18 and 20 in ZHA-9313 |
| design/radius | offScale | 2 | border radius off the radius scale and not half the element's size (5, 2) |
| design/font-size | offScale | 3 | `fontSize` off the type scale (26, 30, 10, 4) |
| design/line-height | offScale | 1 | `lineHeight` neither a token line height nor 1.18 to 1.5 times its font size |
| design/elevation | offScale | 2 | elevation 10 and 40, used for stacking |
| design/duration | offScale | 8 | animation duration 70, 80, 150, 160, 280 or 500 |
| design/colour | literal | 15 | colour literal outside `src/theme` (wallpaper presets, plain backgrounds and the icon mask are content and excluded) |
| design/icon-size | offScale | 14 | `Icon` size 12, 14, 28 or 40; 18 and 22 are design sizes since ZHA-9313 |
| design/ripple | unbounded | 0 | explicit `android_ripple` on a rounded, unclipped Pressable without a radius or `borderless` |
| design/bottom-inset | direct | 0 | bottom safe-area inset read outside `src/ui/insets.ts` (`insets.bottom`, `useSafeAreaInsets().bottom`, a destructured `bottom`); 17 reads in 13 files at `d7649c9`, moved to `useBottomInset` in ZHA-8184 |

Two guards outside the script also stand at zero: `StyleSheet.hairlineWidth` outside `src/theme` and `stroke.hairline` on a curved style (`no-restricted-syntax`, from 79 curved hairlines at `1cbf970` to 0 after ZHA-8109), and `Pressable` or a `Touchable*` control imported from `react-native` outside `src/ui/Pressable` (`no-restricted-imports`).

## Regression guard

Every rule marked **lint** on this page fails `npm run lint`, the required `lint` check of CI. The rules live in `lint/design.js` and are switched on for `src/**/*.{ts,tsx}` outside `src/theme` in `eslint.config.js`; `__tests__/design-guard.test.ts` and `__tests__/stroke-guard.test.ts` show each rule failing on an example and passing the allowed forms.

The 92 hits counted above, in 48 files, sit in `lint/design-exceptions.js`: for each file, the rule and the exact values allowed there. A hit whose value is not listed for its file fails, so a new literal in a listed file fails like anywhere else. An exception that no longer matches a hit fails too and names the entry to delete, so the list only shrinks: a fix removes its entry in the same change, and nothing is ever added to it. Inline disable comments are not used.

The exceptions are not an audit waiver. They were taken as they stood when the guard landed, before the screen audit (ZHA-8113) graded any finding. When the audit grades a listed value A, the batch that fixes it deletes the entry; a listed value never keeps an A finding open.

`design/bottom-inset` has no exceptions: every control at the bottom of the screen takes the system inset plus its own gap from `useBottomInset(gap, keyboardVisible)` (`docs/architecture.md`, Bottom and top insets), never the inset alone or the larger of the two.

Cost: ESLint's `TIMING=all` puts the nine `design/*` rules before `design/bottom-inset` at 68 ms together over the whole repository. Cold `npm run lint` (no `.expo/cache/eslint`), three runs each on a shared machine: 16.7 to 17.0 s before the guard at load 2.7, 17.5 to 18.0 s with it at load 4.6, and 19.2 to 22.2 s before it again at load 5.0, so the difference is within the machine's load noise.
