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
