# Birr Tracker

Android app (React Native + Expo SDK 58) that turns bank and wallet SMS into a local, encrypted spending tracker. The full design is in [PLAN.md](PLAN.md).

## Status

- [x] Phase 0: Expo + router + dev client scaffold, EAS profiles
- [x] Phase 1 (code): local native module `modules/sms` (inbox reading, sender list, SMS receiver → headless JS task) and a test screen
- [ ] Phase 1 (device check): build the dev APK and confirm the live receiver works with the app closed
- [x] Phase 4 (UI, demo data): every screen from the Stitch designs, EN/Amharic, light/dark, PIN lock overlay, widget preview. Runs in the browser with made-up demo data
- [x] Phase 2–3 (code): encrypted SQLite (SQLCipher, key in Keystore), SMS parser tested on real CBE + telebirr formats, import pipeline (dedupe, fees, balances, own-transfer detection), reconcile scan, background task saves to the DB
- [ ] Phase 2–3 (device check): first EAS build, confirm SQLCipher is active (Settings footer) and a real import works
- [ ] Phase 5: PIN hashed (scrypt) in SecureStore + fingerprint on the phone. Until then the browser demo saves its PIN in plain text in localStorage, so use a throwaway PIN like 2580
- [ ] Phase 7: real Android home-screen widget



## Build the development APK (EAS cloud, no Android Studio needed)

```powershell
npx eas-cli@latest login
```
```powershell
npx eas-cli@latest build --profile development --platform android
```
Install the APK from the link EAS gives you, then start the JS server on this PC (phone and PC on the same Wi‑Fi):
```powershell
npx expo start --dev-client
```

## Test Phase 1 on the phone

1. **Allow SMS access.**
2. **Scan inbox senders**, then switch on your bank senders (CBE, telebirr, …).
3. **Read inbox**: the count and the newest 10 messages from those senders should appear.
4. Swipe the app away from Recents. Send yourself a message from a watched sender (or wait for a real bank SMS). Reopen the app → section 4 should show `received` and `task_ran`.
   - `received` without `task_ran` → the background task did not run; tell me your phone model and Android version.
   - `start_failed` → Android blocked the background start; we switch to the WorkManager fallback.

## Scripts

- `npm run typecheck` — TypeScript
- `npm run lint` — ESLint
- `node node_modules/jest/bin/jest.js` — parser and import tests (add new real SMS formats to `src/parsing/__tests__/fixtures.ts`)

Note: `npx expo install` fails in this folder because of the parentheses in `New folder (3)`. Install packages with `npm install <pkg>@<version>` using the version from `node_modules/expo/bundledNativeModules.json`, or move the project to a path without spaces or brackets.
