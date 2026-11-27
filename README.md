# KhataMitra AI — India's Voice-First Khata Book

**Ab Hisaab Likhna Nahi, Bas Bolna Hai!**
**Dukaan Aap Sambhalo, Hisaab KhataMitra Sambhale!**

KhataMitra AI is a voice-first digital Bahi Khata (ledger) for Indian kirana shopkeepers, small retailers, and micro-business owners. It acts as a personal AI Munim — shopkeepers speak their transactions in Hindi, Hinglish, or English, and KhataMitra records, confirms, and saves them automatically.

## Features

- **Two-way voice assistant** — Real microphone input and audible spoken responses using browser Web Speech APIs (no API keys required)
- **Multilingual command parser** — Understands Hindi (Devanagari & Roman), Hinglish, and English
- **Transaction confirmation** — Every transaction is repeated back and confirmed before saving
- **Voice correction** — Correct the amount by voice before saving ("Nahi, 5500 rupaye")
- **Voice cancellation** — Cancel a pending transaction by voice ("Nahi" or "Cancel karo")
- **Digital Bahi Khata** — Full transaction history with search and date filtering
- **Udhaar management** — Customer-wise credit tracking with balance calculations
- **Business dashboard** — Today's sales, purchases, expenses, receipts, and outstanding Udhaar
- **Weekly performance chart** — Sales vs expenses visualization
- **Voice queries** — Ask "Aaj ki bikri kitni?" and get spoken answers
- **Manual entry** — Form-based entry as an accessibility alternative
- **Local persistence** — All data stored in browser IndexedDB, works offline after load
- **Premium fintech UI** — Navy blue, teal, and orange palette with responsive design

## Quick Start

### Option 1: Docker (Hackathon Evaluation)

```bash
docker compose up --build
```

The app will be available at http://localhost:3000

No API keys or external services required.

### Option 2: Native Node.js (Hostinger / Local Development)

**Requirements:** Node.js 22 LTS, npm

```bash
npm install
npm run build
npm start
```

The app will be available at http://localhost:3000

### Option 3: Development Mode

```bash
npm install
npm run dev
```

## Voice Testing

**Important:** Voice features require **Google Chrome** or **Microsoft Edge** browser. Firefox does not support the Web Speech Recognition API.

1. Open the app in Chrome or Edge
2. Allow microphone permission when prompted
3. Tap the microphone button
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
- "Nahi" or "Cancel karo" — cancels
- "Nahi, 5500 rupaye" — corrects the amount

## Architecture

- **Framework:** Next.js 13 (App Router) with TypeScript
- **Styling:** Tailwind CSS + shadcn/ui
- **Voice:** Browser Web Speech API (SpeechRecognition + SpeechSynthesis)
- **Parser:** Deterministic multilingual command parser (no AI APIs)
- **Storage:** IndexedDB (browser-local, no external database)
- **Charts:** Recharts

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
3. Build command: `npm run build`
4. Start command: `npm start`
5. No environment variables required for core functionality

### Docker
```bash
docker compose up --build
```

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 13 (App Router) |
| Language | TypeScript |
| UI | Tailwind CSS, shadcn/ui, Lucide icons |
| Voice | Web Speech API |
| Storage | IndexedDB |
| Charts | Recharts |
| Package Manager | npm |
| Node.js | 22 LTS |

## License

Built for Scaler x Wispr Flow — Build Out Loud Hackathon, Round 2.
