# Google Play

How Kaitech gets from a tag to Google Play, and what Play Console needs before the first upload. Nothing here is done yet except the build: there is no Google Play developer account, no app in Play Console, and no upload from CI.

## The build

Play takes an Android App Bundle (AAB), not an APK. The `Release` workflow builds one in the job `android aab (google play)` ([CI](ci.md#release)), next to the APKs:

| | Value |
|---|---|
| File | `kaitech-<build>-<sha>.aab`, on the GitHub Release of every tag and in `SHA256SUMS.txt`; a manual run from `main` keeps it as the run artifact `kaitech-android-aab` |
| ABIs | `armeabi-v7a`, `arm64-v8a`, `x86`, `x86_64`; Play serves each phone only its own ABI |
| Signing | the release keystore (`ANDROID_KEYSTORE_*` secrets), checked against `.github/android-release-cert.sha256`; this key is the Play **upload key** |
| `versionCode` | `git rev-list --count HEAD`, the same `<build>` as the APKs |
| `versionName` | `version` in `app.json` |
| Checks | signing certificate, all four ABIs, gitleaks over the bundled JS, and again over the unpacked AAB on the draft release |

Upload only the AAB of a tag. Play refuses a `versionCode` it has seen, and a manual run on `main` gets the same `<build>` as a tag on that commit, so an AAB from a manual run can block the tag's upload.

Uploading is manual for now: download the AAB from the GitHub Release and upload it in Play Console. Uploading from CI needs a Play service account and a secret, and Play only accepts API uploads after the first upload was made by hand; it is not built.

## Signing: decide before the first upload

Play re-signs every AAB with the **app signing key** before it reaches phones. The first upload fixes that key for good, so choose first:

| | A. Keep today's key (recommended) | B. Let Google create a new key |
|---|---|---|
| How | Play Console > Create app > App signing > "Export and upload a key from Java keystore": run the PEPK command that the page shows on the release keystore, upload the encrypted zip | accept the default |
| Certificate phones see | the same as today's APK (`26:A6:…:1C:50`, [App identity](app-identity.md)) | a new one, shown in Play Console > Test and release > App integrity > App signing |
| `assetlinks.json` on the link domain and on `kaispace.io` | no change | add the new SHA-256 next to the current one; until then sign-in through the App Link fails for every install from Play |
| Phones with the APK from GitHub | Play updates them in place | must uninstall the APK before installing from Play (different signature) |
| Firebase (push) | no change | no change: FCM does not check the certificate |

With A the upload key and the app signing key are the same keystore. That is allowed; a separate upload key would add nothing while the same keystore keeps signing the GitHub APKs. Keep a copy of the keystore and its passwords outside GitHub: if it is lost, A can no longer update the app, and B can only reset the upload key through Play support.

After the first upload, whichever option: write the app signing SHA-256 into [App identity](app-identity.md) and check `https://<link domain>/.well-known/assetlinks.json` lists it.

## Developer account

- Create an **organisation** account in the name of Kaitech. It needs a D-U-N-S number and a verified organisation website, and the app's store page shows the organisation as developer.
- A **personal** account created after 13 November 2023 must run a closed test with at least 12 testers for 14 days in a row before it may publish to production. An organisation account does not.
- Fee: one-time USD 25.

## Play Console: App content

Every item is required before the first release, internal testing included unless marked.

| Item | What Kaitech answers | Status |
|---|---|---|
| Privacy policy | `https://kaitech.io/privacy/mobile`: an Odoo website page on kaitech.io (English, then Indonesian on the same page), published 8 December 2026, not in the site menu; edit it in Website > Site > Pages. It names what the app collects (below), Google FCM and the KaiBot model provider as processors, and `corporate@kaitech.io` for deletion requests. Keep it and the Data safety form in step | published |
| App access | "All or some functionality is restricted": every screen is behind sign-in, so give the reviewer a demo account on the default server and the steps (Sign in > lab0 page > Chat). The account must stay signed-in capable during review | needs a dedicated review account, not an E2E account (CI prunes their idle devices) |
| Ads | no ads | |
| Content rating | IARC questionnaire: communication app with user chat and calls between colleagues | |
| Target audience | 18 and over (work app) | |
| Data safety | see below | |
| Government app, financial features, health | no | |
| Account deletion | accounts are created by the organisation on its Odoo server, not in the app; say so, and point to the organisation's admin for deletion | confirm with the privacy policy |

### Data safety

What the app sends to the Kaitech server the user signs in to ([Attendance and time off](attendance-and-leave.md), [Calls](calls.md), [Architecture](architecture.md)):

- Location: precise, when sending a place in chat, during a live location share the user started (it keeps sending while the share runs, through a foreground service with a notification), and when checking in for attendance. No background location permission.
- Photos and videos: those the user sends in chat, profile photo, and the face photo taken at attendance check-in.
- Audio: voice messages, call audio, and meeting recordings (MoM).
- Messages: chat messages and attachments.
- Personal info: name, email and work details of the signed-in user and colleagues, from Odoo.
- Device identifiers: the FCM push token, sent to the server so it can push to this phone.
- In transit: encrypted (HTTPS and the call's WebRTC encryption).

Mark nothing as shared with third parties unless the privacy policy says so; FCM delivery by Google counts as a service provider.

## Play Console: sensitive permissions

Play asks for a declaration, and for some a video, for these. Source: `modules/kaitech-call/android/src/main/AndroidManifest.xml` and the plugins in `app.json`. Before filling them in, list what the release build really asks for:

```bash
aapt2 dump permissions kaitech-<build>-<sha>.apk
```

| Permission | Why Kaitech uses it | Declaration |
|---|---|---|
| `USE_FULL_SCREEN_INTENT` | incoming call rings full-screen over the lock screen | "Full-screen intent": calling app |
| `FOREGROUND_SERVICE_MEDIA_PLAYBACK` | the ringtone of an incoming call (`CallService`) | foreground service, video of a call ringing on a locked phone |
| `FOREGROUND_SERVICE_MICROPHONE`, `_CAMERA` | an ongoing voice or video call (`CallService`), a KaiSpace room with the microphone on (`RoomService`, [KaiSpace](kaispace.md)), and a MoM recording with the screen off (expo-audio) | foreground service, video of a call and of a MoM recording that keep running with the screen off |
| `FOREGROUND_SERVICE_DATA_SYNC` | a KaiSpace room with the microphone off (`RoomService`), declining a call and replying to a message from the notification (`CallDeclineTask`, `MessageTask`) | foreground service |
| `FOREGROUND_SERVICE_MEDIA_PROJECTION` | screen sharing in a call | foreground service, video of screen sharing |
| `FOREGROUND_SERVICE_LOCATION` | a live location share in chat (15 minutes to 8 hours) keeps sending with a notification and a Stop action ([Architecture](architecture.md)) | foreground service, video of starting and stopping a live location share |
| `ACCESS_FINE_LOCATION` (no `ACCESS_BACKGROUND_LOCATION`) | place and live location in chat, attendance check-in | location: no background location permission |
| `CAMERA`, `RECORD_AUDIO` | photos and videos in chat, attendance face photo, QR scan, calls, voice messages | no separate form |
| `READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO` | not in the build: `android.blockedPermissions` in `app.json` removes the two that the `expo-media-library` plugin adds. Play's photo and video permissions policy allows them only when broad access is the app's core purpose; Kaitech picks media through the system photo picker (`expo-image-picker`) and only writes to the gallery when saving (`MediaLibrary.requestPermissionsAsync(true, …)`), which needs no read permission on Android 10 and newer | nothing to declare; `aapt2 dump permissions` on the release APK must not list them |

## Store listing

- App name `Kaitech`, short description (80 characters) and full description (4000), in `en-US` and `id-ID`.
- App icon 512 × 512 PNG and feature graphic 1024 × 500 PNG or JPEG ([Branding](branding.md) has the sources).
- Phone screenshots, 2 to 8, PNG or JPEG: the [reference screens](screens/README.md) are WebP and must be converted. The app supports tablets, so add 7-inch and 10-inch tablet screenshots too.
- Category: Business. Contact email and website of the organisation.

## Target API level

Play refuses new apps and updates whose `targetSdkVersion` is older than its yearly minimum. Expo SDK 58 sets the target; Play Console shows the build's target after upload and warns ahead of each deadline. Moving to a newer target means an Expo SDK upgrade, not a change in this repo's config.

## First release, step by step

1. Create the organisation developer account and the app (`Kaitech`, app, free).
2. Choose the signing option above; with A, upload the PEPK zip.
3. Fill in App content (privacy policy URL `https://kaitech.io/privacy/mobile`) and the permission declarations.
4. Tag a release as usual ([Cutting a release](releases.md#cutting-a-release)), download `kaitech-<build>-<sha>.aab` from the GitHub Release, and upload it to **Internal testing**.
5. Add the team as internal testers, install from the Play link, and check sign-in through the App Link, push, and an incoming call on a locked phone: these are what a wrong signing key or a missing declaration breaks.
6. Record the app signing SHA-256 in [App identity](app-identity.md), then promote to closed testing or production.
