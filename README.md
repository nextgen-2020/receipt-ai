# receipt-ai

An AI expense tracker built as a **React Native app with a Node.js API**. You can add an expense by photographing a receipt, typing a sentence ("Paid 450 for lunch at Starbucks"), speaking, or letting the app read bank/UPI SMS alerts. An LLM turns each input into structured, validated data, and you confirm it before it's saved.

> 🚧 Work in progress. See the [roadmap](docs/ROADMAP.md) for milestones.

## Ways to add an expense

| Method                         | How                                           | Status          |
| ------------------------------ | --------------------------------------------- | --------------- |
| Receipt scan                   | Photo → vision LLM → JSON                     | Planned (M4)    |
| Plain-language text            | "Paid 450 for lunch at Starbucks" → LLM       | Planned (M4)    |
| Voice                          | Speech-to-text → same path as text            | Planned (M5)    |
| SMS reading (Android)          | Kotlin TurboModule reads bank/UPI SMS → LLM   | Planned (M6)    |
| Manual form                    | AI suggests a category from the merchant name | Planned (M3–M4) |
| UPI QR, share sheet, recurring | Stretch goals                                 | Planned (M9)    |

## Tech stack

- **Mobile:** React Native (New Architecture), TypeScript, React Query
- **API:** Node 20, Fastify 5, TypeScript, Postgres + Prisma, zod
- **AI:** LLM provider interface (Claude first), structured JSON output, tool calling, RAG with pgvector, and an eval suite in CI
- **Tooling:** Yarn 4 workspaces, ESLint, Prettier, Vitest, GitHub Actions

## Repo layout

```
apps/api          Fastify API
apps/mobile       React Native app (added in M3)
packages/shared   zod schemas + types shared by app and API
```

## Run locally

Needs Node 20 (`nvm use`) and Corepack (`corepack enable`).

```sh
yarn install
yarn workspace @receipt-ai/api dev     # http://localhost:3000/health
```

## Checks

```sh
yarn lint && yarn format:check && yarn typecheck && yarn test
```

These same checks run in CI on every push and pull request.
