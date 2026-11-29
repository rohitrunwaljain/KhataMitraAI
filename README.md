# KhataMitra AI — India's Voice-First Khata Book

**Ab Hisaab Likhna Nahi, Bas Bolna Hai!**
**Dukaan Aap Sambhalo, Hisaab KhataMitra Sambhale!**

KhataMitra AI is a voice-first digital Bahi Khata (ledger) for Indian kirana shopkeepers, small retailers, and micro-business owners. It acts as a personal AI Munim — shopkeepers speak their transactions in Hindi, Hinglish, or English, and KhataMitra prepares a draft and records it after the merchant confirms.

## Features

- **Two-way voice assistant** — Real microphone input and audible spoken responses using configured Sarvam recognition or the browser speech service
- **Multilingual command parser** — Understands Hindi (Devanagari & Roman), Hinglish, and English
- **Transaction confirmation** — Every transaction is repeated back and confirmed before saving
- **Voice correction** — Correct the amount by voice before saving ("Nahi, 5500 rupaye")
- **Voice cancellation** — Cancel a pending transaction by voice ("Cancel karo")
- **Digital Bahi Khata** — Full transaction history with search and date filtering
- **Udhaar management** — Customer-wise credit tracking with balance calculations
- **Business dashboard** — Today's sales, purchases, expenses, receipts, and outstanding Udhaar
- **Weekly performance chart** — Sales vs expenses visualization
- **Voice queries** — Ask "Aaj ki bikri kitni?" and get spoken answers
- **Manual entry** — Form-based entry as an accessibility alternative
- **Local persistence** — Ledger data is stored in your browser. Browser voice recognition may require an internet connection.
- **Premium fintech UI** — Navy blue, teal, and orange palette with responsive design

## Quick Start

### Option 1: Docker (Hackathon Evaluation)

```bash
docker compose up --build
```

The app will be available at http://localhost:3000

No API keys or sign-in are required. The browser speech service may require an internet connection.

### Option 2: Standalone Node.js (Production or Local Smoke Test)

**Requirements:** Node.js 22 LTS, npm

```bash
npm ci
npm run build
cp -R public .next/standalone/
cp -R .next/static .next/standalone/.next/
HOSTNAME=127.0.0.1 PORT=3000 node .next/standalone/server.js
```

The app will be available at http://localhost:3000

### Option 3: Development Mode

```bash
npm ci
npm run dev
```

## Voice Testing

**Recommended:** Use desktop or Android Chrome. Voice requires microphone access and generally an internet connection. Use manual entry on browsers without a working recognition engine.

1. Open the app in Chrome or Edge
2. Tap the microphone button
3. Allow microphone permission when prompted, then wait for **Listening**
4. Speak a command, e.g., "Aaj 5000 rupaye ki bikri hui"
5. Listen to the confirmation
6. Say "Haan" to save, or "Nahi, [new amount]" to correct

### Test Commands

**Hindi (Roman):**
- "Aaj 5000 rupaye ki bikri hui"
- "300 rupaye kharcha hua"
- "Ramesh ko 800 rupaye ka udhaar diya"
- "Ramesh ne 300 rupaye wapas diye"

**Hinglish:**
- "Aaj paanch hazaar ki bikri"
- "Saadhe paanch hazaar ki bikri" (5500)
- "Dedh hazaar ka kharcha" (1500)

**English:**
- "5000 rupees sale today"
- "300 rupees expense"

**Queries:**
- "Aaj ki bikri kitni hui?"
- "Aaj ka kharcha batao"
- "Aaj ka hisaab batao"
- "Ramesh ka udhaar kitna baaki hai?"

**Confirmation flow:**
- "Haan" or "Save karo" — confirms and saves
- "Cancel karo" — cancels
- "Nahi, 5500 rupaye" — corrects the amount

## Hosted Sarvam and privacy

Auto is the default recognition setting. On a server with `SARVAM_API_KEY`, a browser with microphone capture can use Saaras v4 verbatim without signing in or entering credentials. The browser receives a signed, anonymous, HTTP-only cookie. The separate `SARVAM_DIAGNOSTIC_TOKEN` protects developer diagnostics and is optional. Use **Browser Speech Recognition** in Profile to opt out of Sarvam.

When Sarvam is active, KhataMitra sends short microphone recordings through its server to Sarvam AI for transcription. The app does not persist those recordings on its server. Browser recognition may separately send audio to the browser vendor's service. The ledger is browser-local, although spoken names and amounts are part of the audio sent for transcription. [Sarvam privacy information](https://www.sarvam.ai/privacy-policy)

If Sarvam is unconfigured, is out of credits, reaches a limit, or fails, browser recognition takes over when available. After an in-progress failure, the app keeps the draft and asks you to repeat that reply. The ledger changes only after an explicit confirmation.

### Recommended hackathon limits

| Environment variable | Default | Purpose |
| --- | ---: | --- |
| `SARVAM_DAILY_REQUESTS` | 200 | Upstream calls per UTC day, shared with diagnostics |
| `SARVAM_MAX_CONCURRENT` | 3 | Simultaneous upstream calls, shared with diagnostics |
| `SARVAM_SESSION_PER_MINUTE` | 12 | Public upload attempts per browser session |
| `SARVAM_IP_PER_MINUTE` | 30 | Public upload attempts per trusted client IP or shared bucket |
| `SARVAM_CLIENT_IP_HEADER` | Blank | Set only if your ingress overwrites a header with the verified client IP. For a forwarded chain the application reads the last address. |

Set `SARVAM_DAILY_REQUESTS=100` for a tighter demo budget, or `0` to disable upstream billing. Set values in Hostinger's Node.js **Environment Variables** or in the Git-ignored root `.env` for Compose. None of the optional variables are needed for key-free use. Use `.env.example` for development and deployment names.

The public server validates mono PCM audio by sample count and caps it at 15 seconds and 1,440,044 bytes. Upload reads time out after five seconds and provider requests after 20 seconds. The server rejects byte-identical public clips for 60 seconds. Identical replay prevention and counters are in memory per running process. Refreshing or opening a new tab retains the cookie, and clearing it still leaves the IP or shared limit. Counters reset on restart and are not shared across processes, instances, or regions. Without a verified IP header, all public callers share the conservative bucket. Keep the provider credit balance or billing cap low. Use a shared limiter and trusted ingress before multi-instance public use.

Sarvam lists speech-to-text pay-as-you-go at ₹0.49 per billable minute before GST. At 200 public calls of the maximum 15-second length, the nominal audio charge is about ₹24.50 before GST. Diagnostics share the request count but can submit longer clips and optionally make two billable calls. The daily request limit is not a rupee cap. [Sarvam pricing](https://docs.sarvam.ai/api/getting-started/pricing)

## Architecture

- **Framework:** Next.js 15 (App Router) with TypeScript
- **Styling:** Tailwind CSS + shadcn/ui
- **Voice:** Optional Sarvam Saaras v4 REST with browser SpeechRecognition fallback and browser SpeechSynthesis
- **Parser:** Deterministic multilingual command parser (no AI APIs)
- **Storage:** IndexedDB (browser-local, no external database)
- **Charts:** Recharts
- **External voice services:** Sarvam Speech-to-Text over HTTPS and the browser vendor speech service. Sarvam uses the built-in Node.js HTTP APIs and adds no SDK dependency.

### Key Components

- `lib/parser/` — Multilingual transaction parser and number normalizer
- `lib/voice/` — Speech recognition, speech synthesis, and conversation state machine
- `lib/i18n/responses.ts` — Centralized voice response templates
- `lib/db.ts` — IndexedDB storage layer
- `lib/calculations.ts` — Financial calculation utilities
- `hooks/use-voice.ts` — React hook integrating voice + conversation state
- `components/voice-assistant.tsx` — Voice UI with mic button, waveform, and confirmation

## Running Tests

```bash
npx tsx tests/numbers.test.ts
npx tsx tests/parser.test.ts
npx tsx tests/calculations.test.ts
```

Or run all tests:
```bash
npm test
```

## Browser Compatibility

| Feature | Chrome | Edge | Safari | Firefox |
|---------|--------|------|--------|---------|
| Voice input (STT) | Yes | Yes | Partial | No |
| Voice output (TTS) | Yes | Yes | Yes | Yes |
| IndexedDB | Yes | Yes | Yes | Yes |

Manual entry is always available as a fallback for browsers without voice support.

## Deployment

### Hostinger
1. Connect this GitHub repository in Hostinger's deployment panel
2. Set Node.js version to 22
3. Select the Next.js preset. For a custom standalone deployment, use the build and asset-copy commands in Option 2, then use `.next/standalone/server.js` as the Node entry point. On a host, use the platform's assigned port and bind to `0.0.0.0`.
4. Leave environment variables blank for key-free use, or configure the optional Sarvam variables above.

### Docker
```bash
docker compose up --build
```

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 15 (App Router) |
| Language | TypeScript |
| UI | Tailwind CSS, shadcn/ui, Lucide icons |
| Voice | Web Speech API |
| Storage | IndexedDB |
| Charts | Recharts |
| Package Manager | npm |
| Node.js | 22 LTS |

## License

Built for Scaler x Wispr Flow — Build Out Loud Hackathon, Round 2.

### Voice acceptance checks

Open `/app` in desktop Chrome, Android Chrome and desktop Edge. Use HTTPS or
`localhost`, allow the microphone on the first tap and speak when the status
changes to **Listening**. If voice is unavailable, use **Manual Entry** or
the typed reply field for a pending entry.

- Say “Aaj paanch hazaar udhaar diye”, wait for the name prompt, then wait
  several seconds before saying “Rahul ke naam par”. Wait for the confirmation
  prompt and say “Haan, save kar do”. Check for exactly one ₹5,000 entry.
- Record a ₹5,000 sale, reply “Nahi, 5500 rupaye”, and check that ₹5,500 is
  displayed before confirming. Try silence and Cancel on separate entries.
- Give Ramesh ₹800 in Udhaar and record a ₹300 Udhaar repayment. Verify ₹500
  outstanding in the Udhaar view and by asking for Ramesh's balance.
- Let a confirmation window expire, then use the existing draft to confirm or
  correct it. Try denying the microphone and confirming a complete draft by hand.
- Refresh, then reopen the same origin in the same browser profile. Check
  entries, customer balances, settings and dashboard totals.
- Open Voice Debug for timestamps, browser recognition events and transcripts.
  The panel stays in the page and may contain merchant names and amounts.
