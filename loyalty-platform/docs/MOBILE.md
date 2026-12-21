# Customer mobile app — build and store deployment

Expo SDK 58 · React Native 0.88 · Expo Router · TypeScript. Source: `apps/mobile`.

## Features

- Sign-up (full name, phone, e-mail, password, marketing consent) with a 6-digit e-mail verification code
- Sign-in with password, with an e-mail code, or with an SMS code (when an SMS provider is configured)
- Password recovery with an e-mail code; account deletion request
- Home: greeting, balance, progress to the next reward, offers (banners), rewards, latest activity, nearby branches
- Loyalty card: QR code with a short-lived opaque token (auto-renewed) + member code fallback
- Rewards with eligibility computed by the server; "use at the till" screen
- Points history; notifications inbox; notification preferences and marketing consent
- Branch locator: map, distance, open/closed, hours, call, directions
- French / Arabic (right-to-left) / English; MAD formatting; branding loaded from the database

## Configuration

`apps/mobile/.env` (see `.env.example`):

| Variable | Purpose |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase project (public values) |
| `EXPO_PUBLIC_ORG_SLUG` | Organization this build belongs to |
| `EXPO_PUBLIC_ENABLE_PHONE_OTP` | `true` to show "sign in with SMS" |
| `APP_NAME`, `APP_SLUG`, `APP_BUNDLE_ID`, `APP_SCHEME`, `APP_PRIMARY_COLOR`, `APP_BACKGROUND_COLOR` | Store name, identifiers and native colours (`app.config.ts`) |
| `EAS_PROJECT_ID` | From `eas init` — required for push notifications |
| `GOOGLE_MAPS_ANDROID_API_KEY` | Google Maps SDK for Android key (maps on Android) |

Replace `assets/images/icon.png`, `android-icon-*.png`, `splash-icon.png` and `favicon.png` with the brand's
artwork (1024×1024 icon, no transparency for iOS). Colours, logo, texts, rewards and branches are managed in the
admin dashboard and need no new build.

For EAS builds, put the same variables in EAS environment variables
(`npx eas-cli@latest env:create --environment production …`) or in `eas.json` `env`; the `EXPO_PUBLIC_*` values
are embedded in the bundle (they are public by design).

## Brand (quince.ma)

The app follows Quince's identity from quince.ma:

- **Colours** come from `organization_settings` at runtime: plum `#640A35` (primary), yellow `#F2C14E` (accent) and crème `#F7F3E0` (background). `buildTheme` in `src/lib/brand.tsx` derives ink, muted text and hairlines from them, so every pair meets WCAG AA.
- **Fonts** are bundled and loaded in `src/app/_layout.tsx`:
  - Anton for headings, in capitals.
  - Jost for text.
  - Special Elite for small labels.
  - Caveat Brush for the sticker line.
  - Readex Pro for Arabic.

  Weights map to font files through `family()` in `src/components/ui.tsx`. Don't set `fontWeight` on raw `<Text>`.
- **Artwork:**
  - The logotype and symbol in `src/components/logo.tsx` are vector paths from the quince.ma brand files.
  - The cat mascot is `assets/images/cat-cup.png`.
  - The app icon, splash, favicon and Android adaptive icons are rendered from the same symbol.

  A different organization's build replaces these files.

## Development

```bash
cd apps/mobile
npm install
npx expo start                 # Expo Go: everything except maps on Android and push
npm run typecheck && npm run lint
```

Maps (`react-native-maps`) and push notifications require a **development build**:

```bash
npx eas-cli@latest login
npx eas-cli@latest init                    # creates the EAS project, prints the project id → EAS_PROJECT_ID
npx eas-cli@latest build --profile development --platform android   # or ios
```

## Push notifications

1. `EAS_PROJECT_ID` set (above).
2. **Android**: create a Firebase project, add an Android app with the package name (`APP_BUNDLE_ID`), then
   upload the FCM V1 service-account key: `npx eas-cli@latest credentials` → Android → Push Notifications.
3. **iOS**: `eas build` creates the APNs key automatically when you sign in with your Apple developer account.
4. Tokens are registered via `register_push_token()`; the web server sends notifications through the Expo Push
   API (`/api/cron?job=dispatch` and right after each transaction). Optional: enable *Enhanced push security* in
   Expo and set `EXPO_ACCESS_TOKEN` on the web server.

## Production builds

```bash
npm run build:android          # eas build -p android --profile production  → .aab
npm run build:ios              # eas build -p ios --profile production      → .ipa
```

`eas.json` profiles: `development` (dev client), `preview` (internal APK / ad-hoc), `production` (store builds,
auto-incremented build numbers stored remotely).

## Google Play

1. Create a Google Play Console account (one-time fee) and the app (default language French; add Arabic and
   English listings).
2. First upload must be manual: Play Console → *Testing → Internal testing* → upload the `.aab` from EAS.
3. Fill in: app content (privacy policy URL, ads: none, target audience 18+ or as applicable), **Data safety**
   (collected: name, e-mail, phone, purchase history (points), approximate location — not shared, encrypted in
   transit, deletion available in-app), content rating questionnaire, store listing (icon 512×512, feature
   graphic 1024×500, at least 2 phone screenshots).
4. Automated submissions afterwards: create a Google Cloud service account with Play Console access, download the
   JSON key, then `npx eas-cli@latest submit -p android --profile production` (track `internal` as draft in
   `eas.json`; promote to production in the console).
5. Location permission: only "while in use" is requested, for nearby branches.

## Apple App Store

1. Apple Developer Program membership; the bundle id `APP_BUNDLE_ID` is registered automatically by EAS.
2. App Store Connect → *My Apps* → new app (name, primary language French, bundle id, SKU).
3. `npm run build:ios` then `npx eas-cli@latest submit -p ios --profile production` (uploads to TestFlight).
4. App Privacy: same data types as above (linked to the user, not used for tracking). Account deletion is
   available in the app (Profile → Delete my account), as required by guideline 5.1.1(v).
5. Provide a **demo customer account** for App Review (create one in the app on the production backend and give
   the credentials in *App Review Information*), screenshots for 6.7" and 6.5" iPhones, and the support URL.
6. `ITSAppUsesNonExemptEncryption` is set to `false` (standard HTTPS only).

## Over-the-air updates (optional)

JavaScript-only fixes can be shipped without a store review with EAS Update:
`npx expo install expo-updates`, `npx eas-cli@latest update:configure`, then
`npx eas-cli@latest update --branch production`.

## Testing

```bash
cd apps/mobile
npx expo export -p web --output-dir dist-web
MAILPIT_URL=http://127.0.0.1:54324 CASHIER_EMAIL=caisse.casa-ovillage.quince@staff.invalid CASHIER_PASSWORD=… \
  node --env-file=.env scripts/e2e-web.mjs dist-web
```

The script drives the web build of the app in a mobile-sized browser against the real backend: registration with
the e-mail code, QR card, points awarded by a cashier appearing in the app, rewards, branches, notifications,
consent, Arabic RTL, security checks, deletion request, password recovery (29 checks). Test on real Android and iOS
devices before each store release (camera brightness, push, maps, RTL).

## Web preview on Vercel

The same app is exported for the web (`apps/mobile/vercel.json`: `npx expo export -p web` → `dist/`) and deployed
as the Vercel project `quince-rewards-app` (Root Directory `loyalty-platform/apps/mobile`). It is a convenient way
to demo or test the customer journey in a browser; maps, push notifications and the camera need the native build.
Its `EXPO_PUBLIC_*` variables are set on that Vercel project. Native builds read the same public values from
`eas.json` (`preview` and `production` profiles) — only the Supabase URL and the public anon key, never a secret.
