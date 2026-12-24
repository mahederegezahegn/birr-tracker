# Birr Tracker — Implementation Plan

An Android app built with React Native and Expo. It reads bank SMS from senders you choose, turns them into transactions, tracks your spending locally in an encrypted database, sits behind a biometric lock, and has a home-screen widget.

## 1. Decisions you made

| Area | Decision |
|---|---|
| SMS sources | Ethiopian banks and wallets (CBE, Awash, Dashen, BOA, telebirr, M-Pesa ET…), amounts in ETB |
| Selection | You pick **senders**. All past and future SMS from them are imported |
| Distribution | Personal APK (sideload). Not on Play Store, because of the READ_SMS policy |
| Framework | Expo (latest SDK) + dev build + prebuild, TypeScript |
| Build | EAS cloud build (no local JDK or Android SDK needed) |
| Storage | SQLite encrypted with SQLCipher. The key is in Android Keystore |
| Live import | A background receiver handles new SMS, even when the app is closed |
| Biometric | Lock on open and after 60 s in the background, with a PIN fallback |
| Widget | Today/month totals, budget bar, last transactions, account balances |
| v1 features | Auto categories, charts and reports, budgets per category |
| Language | English + Amharic |

## 2. Tech stack

| Concern | Choice | Why |
|---|---|---|
| App shell | `expo`, `expo-dev-client`, `expo-router` | File-based routing. A dev client lets us use custom native code |
| SMS access | **Local Expo Module in Kotlin** (`modules/sms`) | No maintained RN SMS library exists. We control the permissions, inbox query and receiver |
| Background import | `BroadcastReceiver` (SMS_RECEIVED) → Headless JS task | The parser lives in TypeScript only, not duplicated in Kotlin |
| Database | `expo-sqlite` with `useSQLCipher: true` + **Drizzle ORM** + migrations | Encrypted at rest, typed queries, live queries for the UI |
| DB key | 256-bit random key in `expo-secure-store` (Keystore-backed) | It is **not** biometric-gated, so the background import and the widget can open the DB (see §6) |
| Biometrics | `expo-local-authentication` | Fingerprint, face, or device credential |
| PIN hashing | `@noble/hashes` (scrypt) + salt in SecureStore | Pure JS and audited |
| Widget | `react-native-android-widget` | Widgets written in JSX. Has an Expo config plugin and a headless update handler |
| Charts | `react-native-gifted-charts` | Pie, bar and line charts, easy to theme |
| UI state | `zustand` | Small. Lock state and filters |
| i18n | `i18next`, `react-i18next`, `expo-localization`, Noto Sans Ethiopic font | Amharic UI and Ethiopic script in the widget |
| Notifications | `expo-notifications` (local only) | Budget alerts at 80% and 100%, optional "new transaction" notice |
| Privacy | `expo-screen-capture` (FLAG_SECURE) | Hides the app in Recents and blocks screenshots |
| Tests | Jest + `@testing-library/react-native` | Parser and rules are pure functions and get heavy test coverage |

## 3. Architecture

```
            ┌──────────────── Android ────────────────┐
 SMS ──►  SmsReceiver (Kotlin, manifest-registered)
            │  filter: sender ∈ enabled senders (prefs mirror)
            ▼
         ImportTaskService (HeadlessJsTaskService)
            │  extras: {address, body, timestamp}
            ▼
 ┌──────────────────────── JS (headless) ─────────────────────────┐
 │ importPipeline(sms)                                            │
 │   parse(sender template) → Transaction | Unparsed              │
 │   dedupe (unique hash) → categorize (rules) → detect transfers │
 │   insert (Drizzle / SQLCipher) → check budgets → notify        │
 │   requestWidgetUpdate()                                        │
 └────────────────────────────────────────────────────────────────┘
            ▲                                  │
  App open: reconcile scan                     ▼
  (ContentResolver inbox query since    Widget task handler
   last_scanned_at per sender)          (reads DB, renders JSX widget)
```

**Two import paths.** Both go through the same `importPipeline`, which is idempotent:

1. **Live:** receiver → headless task.
2. **Reconcile:** on app open (and on the first sender setup), scan the inbox content provider from `last_scanned_at`. This catches anything the live path missed (killed process, OEM battery killers, phone rebooted). Dedupe makes running both safe.

## 4. Native module `modules/sms` (Kotlin)

JS API:
```ts
requestPermissions(): Promise<'granted' | 'denied' | 'blocked'>
listSenders(opts?: { limit?: number }): Promise<{ address: string; count: number; lastBody: string; lastDate: number }[]>
readInbox(opts: { addresses: string[]; since?: number; limit?: number }): Promise<RawSms[]>
setWatchedSenders(addresses: string[]): void   // mirrored to SharedPreferences for the receiver
```
- Manifest additions (from the module's own AndroidManifest): `READ_SMS`, `RECEIVE_SMS`, `POST_NOTIFICATIONS`, the `<receiver>` for `android.provider.Telephony.SMS_RECEIVED`, and the `<service>` for the headless task.
- The receiver joins multipart PDUs (`Telephony.Sms.Intents.getMessagesFromIntent`) into one body before filtering.
- Senders are normalized: case-insensitive, without spaces. Short codes like `127` and alphanumeric IDs like `CBE` are both supported.

## 5. Data model (Drizzle / SQLite)

Money is stored as **integer santim** (1 ETB = 100), never as floats.

```
senders        id, address UNIQUE, bank_key, display_name, enabled, last_scanned_at
accounts       id, sender_id, masked_number, label, last_balance, last_balance_at
transactions   id, account_id, direction (debit|credit), kind (purchase|transfer|airtime|fee|salary|withdrawal|other),
               amount, currency, balance_after, counterparty, reference, category_id,
               occurred_at, sms_received_at, dedupe_hash UNIQUE, raw_body, note,
               is_internal_transfer, source (sms|manual), created_at
unparsed_sms   id, sender_id, body, received_at, status (pending|ignored|resolved), dedupe_hash UNIQUE
categories     id, key, name_en, name_am, icon, color, kind (expense|income)
category_rules id, field (counterparty|body|kind), op (contains|regex|equals), value, category_id, priority
budgets        id, category_id NULL (=overall), month (YYYY-MM), limit_amount
budget_alerts  budget_id, month, threshold (80|100)   -- so each alert fires only once
settings       key PRIMARY KEY, value
```
Indexes: `transactions(occurred_at)`, `transactions(category_id, occurred_at)`, `transactions(account_id)`.

## 6. Security design

- **DB encryption:** SQLCipher key = 32 random bytes, generated on first launch and stored in SecureStore (Android Keystore). Data is unreadable if the phone storage or an APK backup is pulled.
- **Why the key is not behind biometrics:** the SMS receiver and the widget run while the app is locked or closed and must open the DB. So biometrics gate the **UI**, not the key. That is the right trade-off for a personal finance tracker. A lost or stolen phone is still protected by the device lock + Keystore + DB encryption.
- **App lock:** `AppState` listener. Lock on cold start and after 60 s in the background (configurable: immediate / 30 s / 1 min / 5 min). Biometric prompt first, then the PIN screen as fallback. 5 wrong PINs trigger an increasing cooldown.
- **PIN:** scrypt(PIN, salt), stored in SecureStore. Set up during onboarding. Required if the device has no enrolled biometrics.
- **Widget privacy:** the widget shows money on the home screen without auth, so add a **"Hide amounts on widget"** toggle (shows `•••`) and default it **on** for balances.
- `android:allowBackup="false"`, FLAG_SECURE, no network permission needed besides Expo dev tooling. The release build makes **zero network calls**.

## 7. SMS parser

```
src/parsing/
  types.ts           ParsedTxn, ParseResult
  normalize.ts       collapse whitespace, normalize digits/commas, Ethiopic punctuation
  money.ts           "ETB 1,250.50" | "1,250.50 Birr" | "ብር 1,250.50" → 125050 santim
  templates/
    cbe.ts  telebirr.ts  awash.ts  dashen.ts  boa.ts  mpesa.ts  generic.ts
  index.ts           parse(sender, body, receivedAt) → picks template by bank_key, falls back to generic
  __tests__/fixtures/<bank>/*.txt   real (masked) samples with expected JSON
```
- Each template has ordered regexes per message type: debit, credit, transfer out/in, airtime, fee, ATM withdrawal, balance-only. Each extracts amount, balance, counterparty, reference and masked account.
- **Generic fallback:** keyword scoring (`debited|credited|transferred|paid|received|ተቀንሷል|ገቢ`) + the first currency amount. Low confidence → saved to `unparsed_sms` for review.
- **Needs review screen:** you correct a message once. Then "create a rule from this" stores a custom pattern for that sender.
- **Internal transfers:** a debit at bank A and a credit at wallet B with the same amount within ±10 min → both are flagged `is_internal_transfer` and left out of spending totals (example: CBE → telebirr top-up).
- **Dedupe hash:** `sha256(sender + reference)` when the bank gives a reference/transaction ID, otherwise `sha256(sender + body + minute(timestamp))`.
- **Date:** use the SMS timestamp as the source of truth. Bank-quoted dates are parsed only when they are clearly present.

> ⚠️ **I need real samples.** Bank SMS formats can't be guessed reliably, and telebirr may send messages in Amharic. Please give me 2–4 messages per sender and type (debit, credit, transfer, airtime), with names and account numbers masked (e.g. `1000****1234`). These become the test fixtures.

## 8. Screens (expo-router)

```
app/
  _layout.tsx            providers, i18n, fonts, LockGate
  lock.tsx               biometric prompt + PIN pad
  onboarding/            welcome → language → SMS permission → pick senders → set PIN → first import (progress)
  (tabs)/
    index.tsx            Home: month total, budget ring, today, recent txns, needs-review badge
    transactions.tsx     list + search + filters (account, category, date, direction), group by day
    reports.tsx          category pie, monthly bars (6–12 mo), income vs expense line
    budgets.tsx          overall + per-category limits, progress bars
    settings.tsx         senders, categories & rules, lock timeout, language, widget privacy, rescan, wipe data
  transaction/[id].tsx   detail, edit category/note, mark as internal transfer, view raw SMS
  review.tsx             unparsed messages
  senders.tsx            list from listSenders() with preview of the last message; toggle on/off
```

## 9. Widget (react-native-android-widget)

| Size | Content |
|---|---|
| 2×2 small | Spent today · Spent this month · budget bar |
| 4×2 medium | + last 3 transactions |
| 4×4 large | + account balances (masked if privacy is on) |

- Updated from `importPipeline` (live SMS), on app foreground, and by the system's `updatePeriodMillis` (30 min) as a fallback.
- Tapping the widget opens the app (with the lock applied) to the Home tab or the transaction list.
- Bar colour: green under 80%, amber from 80 to 100%, red over 100%.
- Localized (EN/AM) with an Ethiopic font.

## 10. Project structure

```
budget app/
  app/                    routes (above)
  src/
    db/                   schema.ts, client.ts (open + key), migrations/
    parsing/              (above)
    import/               pipeline.ts, reconcile.ts, headlessTask.ts, transfers.ts
    categorize/           rules.ts, defaults.ts (seed categories + rules)
    budgets/              compute.ts, alerts.ts
    security/             lock store, pin.ts, biometrics.ts
    widget/               WidgetTaskHandler.tsx, SmallWidget.tsx, MediumWidget.tsx, LargeWidget.tsx
    i18n/                 en.json, am.json, index.ts
    ui/                   shared components, theme
  modules/sms/            Expo local module (Kotlin + TS bindings)
  app.config.ts           plugins: sqlite (SQLCipher), widget, notifications, build-properties
  eas.json                profiles: development (dev client APK), preview (release APK)
```

## 11. Build phases

| # | Phase | Done when |
|---|---|---|
| 0 | **Scaffold**: Expo TS + router + dev client, eas.json, lint/jest | Dev-client APK installs from EAS and opens |
| 1 | **Native SMS spike**: `modules/sms` permissions, `listSenders`, `readInbox`, receiver → headless task log | New SMS from a watched sender shows up in the JS log with the app closed. *Biggest risk, so it goes first* |
| 2 | **Encrypted DB**: SQLCipher + key + Drizzle schema + migrations + seed categories | DB opens in the UI and the headless task; file is unreadable without the key |
| 3 | **Parser + pipeline**: templates from your samples, generic fallback, dedupe, transfers, unit tests | All fixtures pass; reconcile imports history without duplicates |
| 4 | **Core UI**: onboarding, sender picker, Home, transactions, detail, review | Full flow works on the device |
| 5 | **Security**: lock gate, biometrics, PIN, timeout, FLAG_SECURE | Lock behaves per §6; PIN fallback and cooldown work |
| 6 | **Categories, budgets, reports**: rules editor, budgets, alerts, charts | Alerts fire once per threshold; charts match the DB totals |
| 7 | **Widget**: 3 sizes, live updates, privacy toggle | Widget updates within seconds of a bank SMS |
| 8 | **i18n + polish**: Amharic strings, fonts, empty states, dark mode | The whole app and the widget switch languages |
| 9 | **Release APK**: preview profile, signing key, install guide | A signed APK sideloads on a clean phone |

## 12. Risks and how we handle them

| Risk | Mitigation |
|---|---|
| Android may block starting the headless service from the receiver (background limits, Android 12+) | Phase 1 tests this first. Fallback: the receiver enqueues an **expedited WorkManager** job that starts the headless task. The reconcile scan on open always backs it up |
| OEM battery killers (Tecno, Infinix, Xiaomi, Samsung) common in Ethiopia | Onboarding step that links to "disable battery optimization" settings; reconcile on open |
| Bank changes its SMS wording | Generic fallback + Needs review + user rules. Nothing gets lost silently |
| Expo SQLCipher + widget handler both opening the DB | One shared `openDb()` with WAL mode and a single key loader, tested in phase 2 |
| Dual-SIM / multipart SMS | The receiver joins PDUs; the SIM slot is stored if needed later |
| Ethiopian calendar display | v1 uses the Gregorian calendar. Ethiopian calendar display in Amharic mode is a possible v2 item |

## 13. What I need from you

1. **Sample SMS** (masked) for each bank/wallet you use, and which ones you actually use.
2. A free **Expo account** (`npx eas login`) for cloud builds. You log in yourself; I never handle the password.
3. An Android phone with USB debugging or the ability to install APKs, for the dev client.
4. Your preferred app name (placeholder: **Birr Tracker**).
