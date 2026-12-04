# Documentation

| Page | Contents |
|---|---|
| [Releases](releases.md) | release files, cutting a release, what is proven on emulators and simulators, what is not yet verified |
| [Changelog](changelog.md) | what changed in each release |
| [Install the APK](install-android.md) | installing and updating the Android build |
| [Install the IPA](install-ios.md) | re-signing and installing the unsigned iOS build, iOS limits |
| [Store accounts](store-accounts.md) | what waits for Google Play and Apple Developer accounts |
| [App identity](app-identity.md) | application ids, certificate fingerprint, `assetlinks.json` |
| [Branding](branding.md) | logo source, app icon, adaptive and themed icons, iOS Icon Composer package, splash, regenerating the assets |
| [Reference screens](screens/README.md) | how the main screens look on the test phone at the latest release, light and dark, and how to refresh them |
| [Design index](design/screens.md) | every page, section and frame of the Kaitim Android design file with size and node id; tokens in `src/theme/kaitech.json` |
| [Design quality](design-quality.md) | measurable visual rules: spacing, radius, line width, type, surfaces, icons, states, motion, contrast, touch targets, and today's violation counts |
| [Development](development.md) | setup and commands, languages, sign-in, icons and splash |
| [CI](ci.md) | workflows, artifacts, fast path and cache, performance gate, release steps, GitHub secrets |
| [E2E](e2e.md) | Maestro flows, device matrix, screenshots, tablet configuration gate, signed-in flows |
| [Calls](calls.md) | LiveKit calls, ringing, trying a call from this machine |
| [Architecture](architecture.md) | server client, Discovery, Chat, row actions |

All documentation is written in English and lives in this folder; the repo [README](../README.md) is only a summary. A change to a feature or its behaviour updates the matching page in the same PR.
