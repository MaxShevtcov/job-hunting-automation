# Plan: Job Hunting Automation Platform

**TL;DR**: NestJS бэкенд с LangGraph (GPT-4o) для AI-агентов, Playwright+stealth для скрапинга LinkedIn / hh.ru / Habr Career, gramjs (MTProto) для переписки с HR от имени личного Telegram-аккаунта, Qdrant для RAG, PostgreSQL + BullMQ для персистентности и очередей. AGENTS.md и SKILL.md из обоих репозиториев — в корень проекта.

---

## Стек

| Слой | Инструменты |
|---|---|
| Бэкенд | NestJS, TypeScript strict |
| LLM / Агенты | LangGraph.js + OpenAI GPT-4o |
| Скрапинг | Playwright + `playwright-extra-plugin-stealth` |
| База данных | PostgreSQL (TypeORM) |
| Векторный поиск | Qdrant (RAG) |
| Очереди / кэш | Redis + BullMQ (`@nestjs/bullmq`) |
| Telegram (HR) | gramjs (MTProto, личный аккаунт) |
| Telegram (уведомления) | nestjs-telegraf (бот) |
| Инфраструктура | Docker Compose |

---

## Структура проекта

```
/
├── AGENTS.md              ← NestJS best practices (Kadajett) + LangChain guide (langchain-ai)
├── SKILL.md               ← Kadajett/agent-nestjs-skills
├── .env.example
├── docker-compose.yml     ← postgres, redis, qdrant
├── src/
│   ├── main.ts
│   ├── app.module.ts
│   ├── config/            ← @nestjs/config + Joi валидация
│   ├── shared/            ← фильтры, интерцепторы, логгер
│   ├── scrapers/
│   │   ├── linkedin/      ← Playwright + stealth
│   │   ├── hh/            ← hh.ru API + Playwright
│   │   └── habr/          ← Playwright
│   ├── jobs/              ← entity + service + repository
│   ├── hr-contacts/
│   ├── resumes/
│   ├── applications/      ← application + correspondence
│   ├── ai/
│   │   ├── llm/           ← OpenAI wrapper
│   │   ├── rag/           ← Qdrant сервис
│   │   └── langgraph/
│   │       └── graphs/
│   │           ├── resume-adaptation.graph.ts
│   │           ├── cover-letter.graph.ts
│   │           └── communication.graph.ts
│   ├── communication/     ← gramjs + оркестрация
│   ├── telegram/          ← bot уведомления
│   └── queue/
│       └── processors/    ← scrape / ai / communication
```

---

## Сущности (TypeORM)

| Entity | Ключевые поля |
|---|---|
| `Job` | source, url, title, company, description, requirements, salary, status |
| `HRContact` | name, linkedinUrl, telegramUsername, company, jobId |
| `Resume` | content (JSON/md), version, isBase |
| `Application` | jobId, hrContactId, resumeId, coverLetter, status |
| `Correspondence` | applicationId, direction (in/out), content, platform |

---

## LangGraph агенты

1. **ResumeAdaptationGraph** — `analyzeJob → matchSkills → adaptSections → finalize`
2. **CoverLetterGraph** — `analyzeJob → retrieveSimilar (RAG) → draft → refine`
3. **CommunicationGraph** — `loadContext → retrieveCorrespondence (RAG) → generateMessage → [human-in-loop interrupt] → send`

**RAG коллекции в Qdrant**: `resumes`, `jobs`, `correspondence`

---

## Очереди BullMQ

| Очередь | Задача | Расписание |
|---|---|---|
| scraper | scrape-linkedin | каждые 6ч |
| scraper | scrape-hh | каждые 2ч |
| scraper | scrape-habr | каждые 4ч |
| ai | adapt-resume | при новом совпадении |
| ai | generate-cover-letter | после адаптации резюме |
| communication | send-message | после генерации |
| communication | check-inbox | каждые 30 мин |

---

## Фазы реализации

### Phase 1 — Foundation *(всё параллельно)*

1. NestJS scaffold с TypeScript strict
2. Docker Compose: PostgreSQL, Redis, Qdrant
3. ConfigModule с Joi-схемой (fail-fast при старте)
4. SharedModule: глобальный exception filter, структурированный logger (pino)
5. AGENTS.md + SKILL.md в корне (скачаны с репозиториев)

### Phase 2 — Data Layer *(зависит от Phase 1)*

6. Все TypeORM entities + custom repositories
7. `data-source.ts` + начальная миграция
8. Qdrant wrapper-сервис

### Phase 3 — Scrapers *(зависит от Phase 2, параллельно с Phase 4)*

9. `PlaywrightService` (singleton pool) + stealth plugin
10. `LinkedInScraper` — вакансии + HR-контакты
11. `HhApiService` — официальный REST API hh.ru (OAuth2, без Playwright)
12. `HabrScraper` — Playwright
13. BullMQ scraper-процессоры + cron-планировщики

### Phase 4 — AI Layer *(зависит от Phase 2)*

14. `OpenAIService` — ChatOpenAI через LangGraph
15. `RagService` — Qdrant upsert / similarity search
16. `ResumeAdaptationGraph` — LangGraph StateGraph
17. `CoverLetterGraph` — LangGraph StateGraph с RAG retrieval
18. `CommunicationGraph` — LangGraph с human-in-loop interrupt
19. BullMQ AI-процессоры

### Phase 5 — Communication *(зависит от Phase 4)*

20. `GramjsService` — MTProto сессия, отправка/приём сообщений
21. `CommunicationService` — оркестрирует gramjs + CommunicationGraph
22. `TelegramBotService` — уведомления пользователю через бот
23. BullMQ check-inbox процессор

### Phase 6 — Application Lifecycle *(зависит от Phase 3, 4)*

24. `ApplicationsService` — конечный автомат статусов (pending → applied → replied → rejected / offered)
25. EventEmitter2-события: `job.found → adapt-resume → generate-cover-letter → send`
26. `CorrespondenceService` — логирование + embed в Qdrant

### Phase 7 — REST API *(зависит от Phase 2–6)*

27. Контроллеры для всех модулей с валидацией DTO
28. Swagger / OpenAPI
29. ClassSerializerInterceptor + response DTOs
 
### PHASE 8 - LangFuse
30. Мониторинг
31. Промптинг
---

## Верификация

1. `docker-compose up` → все сервисы healthy
2. `npm run start:dev` → ConfigModule валидирует .env, app стартует
3. `POST /scrapers/hh/run` → вакансии появляются в БД
4. `POST /applications` → LangGraph адаптирует резюме + генерирует письмо
5. gramjs сессия → Telegram MTProto коннектится, отправляет тестовое сообщение
6. Telegram-бот → уведомление приходит при изменении статуса заявки
7. Qdrant dashboard (`localhost:6333`) → векторы индексированы

---

## Ограничения скоупа (v1)

- Без фронтенда
- LinkedIn: только скрапинг, без автоматической подачи заявок (высокий риск бана)
- Финальное решение по офферам — только за пользователем (human-in-loop обязателен)
- Только Telegram для коммуникации (не email)

---

## Ресурсы

- AGENTS.md источник 1: https://github.com/Kadajett/agent-nestjs-skills (AGENTS.md)
- AGENTS.md источник 2: https://github.com/langchain-ai/langchain-skills (config/AGENTS.md)
- SKILL.md: https://github.com/Kadajett/agent-nestjs-skills (SKILL.md)
