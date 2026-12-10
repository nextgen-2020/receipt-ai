# Roadmap: receipt-ai

## Structure

Yarn 4 workspace monorepo.

```
apps/mobile                React Native (New Architecture, TypeScript)
apps/api                   Node + TypeScript (Fastify), Postgres via Prisma
packages/shared            zod schemas + types (ParsedExpense, Category, ...)
packages/react-native-sms-reader   Kotlin TurboModule (can later be published as project 2 on npm)
```

## Ways to add an expense

All AI entry methods go to **one backend endpoint**, `POST /expenses/parse`, which takes `{ source, text?, image? }` and returns `ParsedExpense` (amount, currency, merchant, date, category, confidence). The user always sees a **confirm/edit screen** before saving, so LLM mistakes never get saved silently.

| #   | Method                    | How it works                                                                                                                                      | Priority                                                         |
| --- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| 1   | Receipt scan              | Camera → image → vision LLM (no separate OCR at first) → JSON                                                                                     | **Core**                                                         |
| 2   | Plain-language entry      | "Paid 450 for lunch at Starbucks" → LLM pulls out the fields                                                                                      | **Core**                                                         |
| 3   | Voice entry               | Device speech-to-text (`@react-native-voice/voice`) → same path as #2                                                                             | **Core**                                                         |
| 4   | SMS reading (Android)     | Kotlin TurboModule reads bank/UPI SMS → LLM parses → expense is created as "pending review". Fallback: user shares the SMS text into the app (#6) | **Core** (portfolio build only; Play Store restricts `READ_SMS`) |
| 5   | UPI QR scan               | Scan `upi://pay?pa=...&pn=...` → payee pre-filled → user adds the amount. No LLM needed                                                           | Stretch                                                          |
| 6   | Share sheet               | Share a screenshot, SMS text or email into the app → goes to #1 or #2                                                                             | Stretch (also the Play-safe SMS path)                            |
| 7   | Recurring expenses        | Rule saved once (rent, subscriptions, EMIs) → backend cron job creates them on schedule                                                           | Stretch (good backend practice)                                  |
| 8   | Manual form + AI category | Normal form; on merchant blur the app calls `/categories/suggest`                                                                                 | Core (the baseline)                                              |

## Milestones (~1–2 weeks each, small commits)

1. **Skeleton**: monorepo, TS strict, ESLint/Prettier, Jest, and GitHub Actions (lint + typecheck + test). Write the README stub and profile README.
2. **Backend basics (step 1)**: Fastify with JWT auth, Postgres + Prisma (`User`, `Expense`, `Category`, `RecurringRule`), and CRUD `/expenses`. Integration tests run against a Postgres service in CI.
3. **Mobile basics + #8**: login, expense list, manual form, and React Query. Add a simple keyword category suggester first; the LLM replaces it in M4.
4. **LLM parsing core: #2 then #1 (step 2)**:
   - `LlmProvider` interface with a Claude implementation (`claude-sonnet-5-5`), so OpenAI/Gemini can be added later.
   - Prompts live in `apps/api/src/prompts/`: a system prompt, few-shot examples (₹/AED, Indian/UAE merchants), and **structured JSON output** validated with the shared zod schema. Low temperature, with the reason explained in the README.
   - Text entry (#2) first, then receipt images (#1) on the same endpoint.
   - Failures: timeouts, retries, re-ask on invalid JSON, manual-form fallback. Log token usage and latency per call.
   - The LLM version of `/categories/suggest` (#8).
5. **Voice entry (#3)**: mic button → transcript → `/expenses/parse` with `source: "voice"`. Handle permissions and partial results.
6. **SMS reading (#4, starts step 3)**:
   - `react-native-sms-reader` as a Kotlin TurboModule (Codegen spec in TS). It exposes `getRecentSms(sinceTs)` and a `BroadcastReceiver` event for new SMS.
   - App filters for bank/UPI sender IDs → batch parse → "To review" inbox.
   - Build flavour `portfolio` includes `READ_SMS`; flavour `play` leaves it out and uses share-sheet (#6) instead.
7. **Streaming chat + tool calling**: "Ask about my spending". The API streams over SSE, and the model calls `getExpenses(range, category)` instead of guessing.
8. **RAG + evals**: pgvector embeddings for questions about past spending. Eval set: ~20 receipts, ~20 text/voice phrases and ~20 sample SMS, each with the expected JSON. A field-accuracy script runs in CI.
9. **Stretch**: #5 UPI QR, #6 share sheet, #7 recurring (cron job + tests).
10. **Polish**: README with a GIF of receipt, voice and SMS entry, an architecture diagram and setup steps. Pin the repo.

## LLM concepts, tied to the work

- Tokens/cost/context window → M4 usage logging, image size limits
- Temperature → M4 extraction settings
- Hallucination → schema validation, confirm screen, tool calling (M7)
- Prompt engineering → versioned prompts + evals (M4, M8)

## Verification

- CI runs green on every push.
- M4: 5 real receipts and 10 typed phrases → JSON passes zod, amounts are correct.
- M5: spoken "two hundred rupees for auto" → amount 200, category Transport.
- M6: on an Android device/emulator, send a test SMS (`adb emu sms send ...`) → a pending expense shows up in "To review".
- M7: "food spend last month?" → the logs show the tool call, and the answer matches the DB.
- M8: the eval script prints accuracy per source and fails CI below the threshold.
