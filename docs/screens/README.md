# Reference screens

How the main screens look on the test phone at the latest release that changed one of them. A reviewer compares a visual change against these pictures, and [Design quality](../design-quality.md) gives the rules behind them.

Phone: Meizu Mblu 21 (Android 17, 720 by 1640 px, 1.75 px per dp), system font size, signed in as the lab0 test account `zha7238_phone`. Release: v0.33.0, taken 6 December 2026 from its published arm64-v8a APK (`kaitech-1966-d9603e3-arm64-v8a.apk`, versionCode 1966). Home shows the attendance card because the test account has not clocked in that day. MoM shows the test account's failed-upload count and the drafts other test runs left; that is the account's real state, not a layout defect. The thread bar shows no name and reads "Channel" because the direct conversation is opened from the person screen while it is not in the loaded chat list; that is a defect listed in the 0.31.0 changelog and still open in 0.33.0, not the intended layout. The next release that changes one of these screens replaces them from its published APK. Thread was taken again on 7 December 2026 from v0.40.0 (`kaitech-2090-e68c0ee-arm64-v8a.apk`, versionCode 2090) for its WhatsApp-style composer (ZHA-9497): smiley and camera inside the field, the filled mic circle outside it; its bar still reads "Channel" for the same open defect. Chat list was taken again on 7 December 2026 from v0.42.0 (`kaitech-2118-683129c-arm64-v8a.apk`, versionCode 2118) for the KaiBot fox avatar (ZHA-9480); the test account has no Coworker conversation row in its list at that time, which is account state.

| Screen | Light | Dark |
|---|---|---|
| Home | ![Home, light](home-light.webp) | ![Home, dark](home-dark.webp) |
| Chat list | ![Chat list, light](chat-list-light.webp) | ![Chat list, dark](chat-list-dark.webp) |
| Thread | ![Thread, light](thread-light.webp) | ![Thread, dark](thread-dark.webp) |
| Tasks | ![Tasks, light](tasks-light.webp) | ![Tasks, dark](tasks-dark.webp) |
| Work | ![Work, light](work-light.webp) | ![Work, dark](work-dark.webp) |
| Discovery | ![Discovery, light](discovery-light.webp) | ![Discovery, dark](discovery-dark.webp) |
| MoM | ![MoM, light](mom-light.webp) | ![MoM, dark](mom-dark.webp) |
| Settings | ![Settings, light](settings-light.webp) | ![Settings, dark](settings-dark.webp) |

## Refreshing them

Do it as step 5 of [Cutting a release](../releases.md#cutting-a-release) whenever the release changed how one of these screens looks.

1. Install the release APK on the Mblu 21 under the phone lock (`flock ~/re/mblu21/.phone.lock`), signed in as the test account, with Indonesian as the app language.
2. For each theme, set it with `adb shell cmd uimode night no` or `yes`, restart the app (`am force-stop io.kaitech.mobile`, then `am start -W -n io.kaitech.mobile/.MainActivity`), open each screen and take `adb exec-out screencap -p`. The thread is the direct conversation `Uji Chat Web (ZHA-7238)`, which holds only text: KLIPY GIFs are third-party media and stay out of a public repository; Home, Chat, Tasks and Work are the four tabs; Discovery and MoM open from their tiles on Work, and Settings from the gear on Work. The thread opens from Search: the person `Uji Chat Web (ZHA-7238)`, then Chat.
3. Cut the status bar (the top 80 px; it shows the phone owner's notifications), scale to 360 px wide and write WebP: `magick shot.png -crop 720x1560+0+80 +repage -resize 360x png:- | cwebp -quiet -q 80 -o chat-list-light.webp -- -`.
4. Set `adb shell cmd uimode night auto` again, update the release line above, and commit the pictures with the release pull request.

Only test accounts and test conversations may appear: the repository is public.
