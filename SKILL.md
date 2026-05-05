---
name: job-hunting-automation-skills
description: >
  Skill index for the Job Hunting Automation project.
  The actual rule files live in .github/instructions/ and are automatically
  applied by VS Code Copilot based on the file being edited.
  For non-Copilot agents (Claude, Cursor, etc.) see AGENTS.md.
---

# Skill Index

## NestJS Skills - `.github/instructions/nestjs/`

| Skill file | Domain |
|---|---|
| `nestjs-architecture.instructions.md` | Feature modules, repository pattern, events |
| `nestjs-di.instructions.md` | Constructor injection, tokens, scopes |
| `nestjs-security.instructions.md` | Validation, guards, rate limiting, secrets |
| `nestjs-database.instructions.md` | TypeORM, migrations, transactions, N+1 |
| `nestjs-api-design.instructions.md` | Controllers, DTOs, interceptors |
| `nestjs-testing.instructions.md` | Unit + E2E test patterns |
| `nestjs-queues.instructions.md` | BullMQ processors, cron jobs |

## Scraping - `.github/instructions/scrapers/`

| Skill file | Domain |
|---|---|
| `playwright-scraping.instructions.md` | PlaywrightService singleton, stealth, rate limiting, ban detection |

## Telegram / Communication - `.github/instructions/telegram/`

| Skill file | Domain |
|---|---|
| `telegram-communication.instructions.md` | gramjs MTProto, flood wait, nestjs-telegraf bot, LangGraph resume |

## LangChain / LangGraph Skills - `.github/instructions/langchain/`

| Skill file | Domain |
|---|---|
| `langgraph-fundamentals.instructions.md` | StateGraph, nodes, routing, streaming |
| `langgraph-persistence.instructions.md` | PostgresSaver, thread_id, stores |
| `langgraph-human-in-loop.instructions.md` | interrupt(), Command.RESUME, Telegram flow |
| `langchain-rag.instructions.md` | Qdrant, embeddings, similarity search |

## Copilot Integration

`.github/copilot-instructions.md` is always injected into every Copilot conversation.
Individual `*.instructions.md` files activate automatically when you edit a file matching their `applyTo` glob.

## Agent Orchestration

See **`AGENTS.md`** in the project root for the workflow diagram, module map, and agent-specific invocation guide.
