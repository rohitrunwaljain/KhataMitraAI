# Project memory

## Product intent & audience

- Voice-first digital ledger and expense tracker for small Indian merchants
- Natural multi-language speech interaction; Hindi is the primary/default language (`hi-IN` locale)
- Offline-first storage
- Android Chrome is a critical real-device testing target alongside web

## Brand personality & voice

- Assistant persona is "Mitra" — conversational, friendly, Hindi-first
- Speaks phrases like "Mitra, ek baar phir boliye" (clarification retry) and "Kis ke naam par udhaar likhun?" (asks customer name for udhaar)
- Transaction types include bikri (sale) and udhaar (credit)

## Visual design & UX direction

- Stack: Next.js, Tailwind CSS, shadcn/ui, lucide-react icons
- Mic button is the primary interaction surface
- Collapsible Voice Debug panel sits below mic button — shows raw transcript, alternative results, normalized text, detected intent, parsed amount, detected customer name, conversation state, mic status, recognition errors
- Manual text input fallback shown when speech unsupported, awaiting name, or voice keeps failing
- Production-quality, non-cookie-cutter UI expected

## Decisions, constraints & rationale

- Number parser handles both Devanagari and Roman Hindi; verified by 212 passing tests — do not rewrite the number engine or rebuild the app
- Make only targeted changes to necessary files; preserve existing working functionality; minimize token consumption
- Speech recognition now requests up to 5 alternatives; conversation machine tries each alternative when primary transcript yields `intent: 'unknown'`
- Dedicated `awaiting_name` conversation state added; standalone names (e.g., Ramesh, Suresh, Amit, Sunita) accepted without requiring transaction keywords
- Name and amount confirmed before saving
- `require()` calls replaced with ES imports in conversation machine
- "use client" directive required for components using React hooks
- Avoid hydration mismatches (Extra attributes: class/style warning)

## Open questions & assumptions

- "Dhai hazaar" failure on Android assumed to originate from speech recognition returning garbled text, not from the parser — debug panel data needed to confirm
- If transcript is correct but amount is wrong, parser may need a targeted fix (awaiting user feedback from debug panel)
- Repeated "ek baar phir boliye" loops traced to garbled transcripts producing `intent: 'unknown'` with no alternatives — now mitigated by alternatives parsing and text fallback
- Effectiveness of `awaiting_name` state on real devices still needs user verification