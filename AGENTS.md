# Job Hunting Automation — Agent Guide

**CRITICAL**: Read the relevant skill file before writing any code. Skipping this causes runtime errors and architectural drift.

## Skill Files (source of truth)

### NestJS Skills — `.github/instructions/nestjs/`
| File | When to apply |
|---|---|
| `nestjs-architecture.instructions.md` | Any module / service / event handler |
| `nestjs-di.instructions.md` | Constructor injection, providers, tokens |
| `nestjs-security.instructions.md` | Auth, validation, rate limiting, secrets |
| `nestjs-database.instructions.md` | TypeORM entities, repositories, migrations |
| `nestjs-api-design.instructions.md` | Controllers, DTOs, interceptors, pipes |
| `nestjs-testing.instructions.md` | `*.spec.ts` or `test/**` files |
| `nestjs-queues.instructions.md` | BullMQ processors, schedulers |

### Scraping & Communication Skills
| File | When to apply |
|---|---|
| `scrapers/playwright-scraping.instructions.md` | `src/scrapers/linkedin/**`, `src/scrapers/habr/**` — PlaywrightService, stealth, rate limiting |
| `telegram/telegram-communication.instructions.md` | `src/communication/**`, `src/telegram/**` — gramjs, bot commands, LangGraph resume |

### LangChain / LangGraph Skills — `.github/instructions/langchain/`
| File | When to apply |
|---|---|
| `langgraph-fundamentals.instructions.md` | Any `src/ai/**` graph or node |
| `langgraph-persistence.instructions.md` | Checkpointers, thread_id, state storage |
| `langgraph-human-in-loop.instructions.md` | `interrupt()`, approval flows, Telegram resume |
| `langchain-rag.instructions.md` | Qdrant, embeddings, document retrieval |

---

## Project-Specific Agent Workflow

```
job.found (EventEmitter2)
  └─► BullMQ: adapt-resume
        └─► ResumeAdaptationGraph (LangGraph, thread_id = jobId)
              └─► BullMQ: generate-cover-letter
                    └─► CoverLetterGraph (LangGraph, thread_id = jobId)
                          └─► BullMQ: send-application
                                └─► CommunicationGraph (LangGraph, thread_id = applicationId)
                                      └─► interrupt() → Telegram notification to user
                                            └─► user approves → resume graph → gramjs sends message
```

## Qdrant Collections

| Collection | Content | Embedding Model |
|---|---|---|
| `resumes` | Chunked resume versions | `text-embedding-3-small` |
| `jobs` | Job descriptions | `text-embedding-3-small` |
| `correspondence` | Past HR messages (in + out) | `text-embedding-3-small` |

## Key Module Map

| Feature | NestJS Module | Key Services |
|---|---|---|
| Scraping | `ScrapersModule` | `PlaywrightService`, `LinkedInScraper`, `HhApiService`, `HabrScraper` |
| AI / LangGraph | `AiModule` | `OpenAIService`, `RagService`, `ResumeAdaptationGraph`, `CoverLetterGraph`, `CommunicationGraph` |
| Communication | `CommunicationModule` | `GramjsService`, `CommunicationService` |
| Notifications | `TelegramModule` | `TelegramBotService` |
| Jobs / Vacancies | `JobsModule` | `JobsService`, `JobsRepository` |
| Applications | `ApplicationsModule` | `ApplicationsService`, `CorrespondenceService` |
| Queues | `QueueModule` | `ScrapeProcessor`, `AiProcessor`, `CommunicationProcessor` |

---

*Merged from Kadajett/agent-nestjs-skills and langchain-ai/langchain-skills — May 2026*
