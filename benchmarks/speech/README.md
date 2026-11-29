# Speech recognition benchmark

The corpus covers the ten financial amounts, Hindi and Hindi–English variants, customer-name prompts, and a small Marathi control. It contains prompts and ground truth. No recordings or live recognition scores are included.

## Collect comparable audio

1. Recruit at least four consenting speakers with different accents. Use fictional customer names and separate speaker IDs from names. Record one natural take per prompt per speaker, plus a second take for the reported failures. Capture a quiet session and repeat the high-priority subset with representative shop noise. Store authorized recordings privately outside Git.
2. Compare providers on the same recordings. Use stable sample IDs such as `s01-quiet-t01`. For streaming runs, send chunks at recording speed, mark the first and last voiced samples, and use the same client-side clock for input and output. Run cold and warm sessions separately. For Chrome, a separately verified `start(audioTrack)` harness can replay clips on versions that support it. Otherwise report controlled speaker playback or live readings as a separate condition, with their own device labels. Keep distance, mic and volume fixed.
3. In Chrome, use Profile → Native Speech Recognition Test. Select Hindi or Marathi, run one prompt per session, and let the browser end naturally. Open **Export benchmark result**, fill in the corpus stimulus ID, sample ID, and device/browser label, and copy the JSON line into a local results file. The export includes final text, alternatives with available confidence, browser errors, and timing. It does not upload data. Capture the actual transaction flow separately through Voice Debug to distinguish browser latency from the application lifecycle.
4. For other engines, produce one JSON line per attempt. Put provider, model, mode, and actual locale in `engine`, and use a stable `device` label that identifies browser version, device, network condition, and capture method. Record outages and empty responses as `transcript: null`. Keep authorized transcripts outside version control.

```json
{"engine":"provider/model/mode/hi-IN","device":"android-chrome-test","stimulus":"2500-hi","sample":"s01-quiet-t01","transcript":"दो हज़ार पाँच सौ रुपये की खरीद","firstInterimMs":420,"finalMs":2280,"postSpeechFinalMs":310}
```

The line above illustrates the format. It is not a measured result.

```bash
npm run benchmark:speech -- /path/to/results.jsonl
# Optional custom manifest
npm run benchmark:speech -- /path/to/results.jsonl /path/to/corpus.json
```

## Interpret the report

- Exact amount accuracy counts all amount attempts, including empty responses. By default, every engine is scored using the same ledger amount parser. For an ASR-only comparison, have a reviewer who cannot see the stimulus ID or ground-truth amount annotate the literal amount expressed by each transcript as `amount` or `null`. Apply this to every amount attempt in the comparison. The report shows annotation coverage and the separate ledger score.
- A scale error means the interpreted amount has a different number of whole-rupee digits than the ground truth. Inspect sample details for thousand-to-lakh errors. The metric measures the result and does not attribute its cause.
- WER uses Unicode-normalized, case-insensitive words with punctuation ignored. Digits versus words and Latin versus Devanagari count as differences. Use amount accuracy for monetary correctness and comparable scripts for raw WER. The name metric checks for the expected full name or an explicitly listed spelling in the transcript.
- First interim and final latencies use speech onset as the origin. Post-speech final latency uses speech end. Browser export uses native event timestamps as proxies. Omit unavailable timings, including interim for REST-only engines. A missing observation is excluded from latency quantiles and reported through the measurement count. Use only one capture method per direct latency comparison.
- Compare matched sample and stimulus IDs across engines. Report per-speaker and per-device results for quiet and noisy conditions. Start with a pilot of about 100 clips. Before promotion, use a held-out second set and require improved exact amount accuracy, fewer scale errors, adequate name accuracy, and acceptable p95 first-interim and final latency on Android and desktop. Keep failed attempts in the denominator.

See [the technical evaluation](./ENGINE-EVALUATION.md) for the candidate engines, architecture, and cost assumptions.

## Sarvam diagnostic setup

The optional Profile diagnostic uses Sarvam's REST endpoint through Node.js `fetch` and `FormData`. The app starts normally with neither secret present. The test is independent of voice transaction entry.

- **Local development** — Open `.env.local` in the repository root, beside `package.json`, using a local editor. Add `SARVAM_API_KEY=<your Sarvam key>` and save. Restart `npm run dev` and open `http://localhost:3000/profile`. Add a separate `SARVAM_DIAGNOSTIC_TOKEN` for this protected diagnostic. Both `.env` and `.env.local` are ignored by Git and excluded from Docker build context.
- **Hostinger preview** — In hPanel open **Websites → Dashboard → Deployments → Settings and redeploy → Environment Variables** for the preview Node.js application. Add `SARVAM_API_KEY` with the key and `SARVAM_DIAGNOSTIC_TOKEN` with a different high-entropy secret generated in a password manager. Apply the variables to the preview build when you are ready to restart or redeploy it. Neither variable should have a `NEXT_PUBLIC_` prefix. The password-style field in Profile takes the separate diagnostic token only.
- **Docker Compose** — Put the same two entries in the ignored root `.env` file, then run `docker compose up --build`. Compose passes them to Node at runtime. Use the separate diagnostic token in Profile. Both variables can be omitted for normal key-free startup.

Open **Profile → Sarvam Speech Recognition Test**, optionally check **Compare with standard transcription**, select **Record**, speak once, then select **Stop and transcribe**. Compare uses the same audio bytes and makes two billable Sarvam requests. The diagnostic limits recordings to 12 seconds, limits uploads to 2 MB, and applies a per-instance request budget before forwarding audio. The UI reports each provider request's server round-trip time. REST does not return live partials. Use consented speech and fictional names during the test.

| Corpus ID | Suggested recording | Expected |
| --- | --- | --- |
| `2500-fraction` | Dhai hazaar rupaye ki kharidi | ₹2,500 |
| `2500-hi` | Do hazaar paanch sau rupaye ki kharidi | ₹2,500 |
| `3500-hi` | Teen hazaar paanch sau rupaye ki bikri | ₹3,500 |
| `5500-hi` | Saadhe paanch hazaar rupaye ki bikri | ₹5,500 |

To score a comparison, put each mode's raw transcript in its own JSONL row with a distinct engine label and the same sample ID. Use `null` for failed attempts. Keep the server duration separately from live speech latency. Enter timing fields in the scorer only if you measured from the required speech landmarks.

[Sarvam REST reference](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe) · [Hostinger Node.js deployment settings](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/)

## Main Sarvam voice flow

On the preview branch, open **Profile → Speech Recognition Engine** and select **Auto** or **Sarvam AI**. Normal voice entry uses an anonymous browser session when Sarvam is configured. The diagnostic token is reserved for the separate developer test. Use **Browser Speech Recognition** to force the key-free engine. No API key is entered in the browser.

Return to **App** and tap the mic once. After speech begins, about 650 ms of quiet ends the recording. The screen shows **Understanding** during the REST request. Recording resumes after Mitra finishes a response that expects a reply. On provider failure, the conversation switches to browser recognition and asks you to repeat the current reply. The draft stays in place. App turns use verbatim only and share the daily and concurrent request budget with diagnostics.

Try `Ramesh Kumar ke naam par dhai hazaar rupaye udhaar diye`. Check that the draft shows Udhaar Given, Ramesh Kumar and ₹2,500. Say `Nahi, teen hazaar paanch sau`, then confirm and verify a single ₹3,500 entry. Repeat on desktop Chrome and Android Chrome, including with a pause, a quiet speaker and shop noise. Ask for the daily summary. In Voice Debug, record **Speech end → spoken response** as well as **Sarvam server round trip**. The first includes endpointing, upload, interpretation and the start of browser speech synthesis.
