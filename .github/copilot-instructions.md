---
applyTo: "**"
---

# Job Hunting Automation — Copilot Instructions

This project is a **NestJS + LangGraph** backend for automated job hunting.
Always apply the relevant skill files below before generating or modifying code.

## Skill Map

| You are working on… | Apply skill |
|---|---|
| Any NestJS module / service / controller | `.github/instructions/nestjs/nestjs-architecture.instructions.md` |
| Constructor injection, providers, scopes | `.github/instructions/nestjs/nestjs-di.instructions.md` |
| Auth, guards, validation, rate limiting | `.github/instructions/nestjs/nestjs-security.instructions.md` |
| TypeORM entities, repositories, migrations | `.github/instructions/nestjs/nestjs-database.instructions.md` |
| Controllers, DTOs, interceptors, pipes | `.github/instructions/nestjs/nestjs-api-design.instructions.md` |
| `*.spec.ts` or `test/**` files | `.github/instructions/nestjs/nestjs-testing.instructions.md` |
| BullMQ processors, queues, schedulers | `.github/instructions/nestjs/nestjs-queues.instructions.md` |
| `src/scrapers/linkedin/**`, `src/scrapers/habr/**` — Playwright + stealth | `.github/instructions/scrapers/playwright-scraping.instructions.md` |
| `src/scrapers/hh/**` — официальный REST API hh.ru (OAuth2, без браузера) | `.github/instructions/nestjs/nestjs-architecture.instructions.md` |
| `src/communication/**`, `src/telegram/**` | `.github/instructions/telegram/telegram-communication.instructions.md` |
| `src/ai/**` — LangGraph graphs/nodes | `.github/instructions/langchain/langgraph-fundamentals.instructions.md` |
| Checkpointers, thread_id, persistence | `.github/instructions/langchain/langgraph-persistence.instructions.md` |
| `interrupt()`, human approval flows | `.github/instructions/langchain/langgraph-human-in-loop.instructions.md` |
| Qdrant, embeddings, RAG pipelines | `.github/instructions/langchain/langchain-rag.instructions.md` |

## Project Layout (quick reference)

```
src/
  config/          ← @nestjs/config + Joi validation
  shared/          ← global filter, interceptor, logger (SharedModule)
  scrapers/        ← linkedin/, habr/ (Playwright + stealth); hh/ (official REST API, no browser)
  jobs/            ← Job entity + service + repository
  hr-contacts/     ← HRContact entity
  resumes/         ← Resume versions
  applications/    ← Application + Correspondence entities
  ai/
    llm/           ← OpenAI wrapper
    rag/           ← Qdrant service
    langgraph/graphs/  ← ResumeAdaptationGraph, CoverLetterGraph, CommunicationGraph
  communication/   ← gramjs MTProto service
  telegram/        ← nestjs-telegraf bot (notifications)
  queue/processors/ ← BullMQ scrape / ai / communication processors
```

## Non-negotiable defaults

- `synchronize: false` in TypeORM — always use migrations.
- Global `ValidationPipe` with `{ whitelist: true, forbidNonWhitelisted: true, transform: true }`.
- Constructor injection only — no property injection.
- LangGraph nodes must never throw — catch errors and return error state.
- Never log `password`, `apiKey`, `session`, or `TELEGRAM_*` values.
