# Plan: Phase 3 — Scraper Tests

**TL;DR:** Добавить юнит-тесты для существующих scraper-сервисов фазы 3, чтобы зафиксировать поведение Telegram, HH, Habr, LinkedIn и планировщика очередей.

**Phases 2**
1. **Phase 1: Telegram + HH unit tests**
    - **Objective:** Написать тесты для `TelegramChannelScraper` и `HhApiService`.
    - **Files/Functions to Modify/Create:** `src/scrapers/telegram/telegram-channel.scraper.spec.ts`, `src/scrapers/hh/hh-api.service.spec.ts`
    - **Tests to Write:**
      - `TelegramChannelScraper.scrapeAll() connects and disconnects client, returns saved count`
      - `TelegramChannelScraper.parseJobPost() extracts title, salary, requirements`
      - `TelegramChannelScraper.scrapeChannel() skips invalid messages and upserts valid jobs`
      - `HhApiService.scrapeVacancies() paginates and saves jobs`
      - `HhApiService.scrapeVacancies() returns 0 on 401 without throwing`
      - `HhApiService.enrichVacancy() upserts vacancy details`
    - **Steps:**
        1. Create test files for Telegram and HH.
        2. Mock external dependencies: `TelegramClient`, `JobsRepository`, `HttpService`.
        3. Write failing tests for parsing and scrape flows.
        4. Implement any necessary test helpers and run `npm test`.

2. **Phase 2: Habr + LinkedIn + Scheduler tests**
    - **Objective:** Добавить тесты для `HabrScraper`, `LinkedInScraper`, и `ScraperSchedulerService`.
    - **Files/Functions to Modify/Create:** `src/scrapers/habr/habr.scraper.spec.ts`, `src/scrapers/linkedin/linkedin.scraper.spec.ts`, `src/queue/processors/scraper-scheduler.service.spec.ts`
    - **Tests to Write:**
      - `HabrScraper.scrapeVacancies() closes context even on error`
      - `HabrScraper.detectBan() returns true for blocked page text`
      - `LinkedInScraper.scrapeVacancies() returns 0 when credentials missing and session absent`
      - `LinkedInScraper.scrapeVacancies() removes stale session and returns 0 on auth issue`
      - `LinkedInScraper.extractHrContact() returns contact when recruiter text found`
      - `ScraperSchedulerService` adds correct jobs to queue for each cron method
    - **Steps:**
        1. Create test files for Habr, LinkedIn, and scheduler.
        2. Mock `PlaywrightService`, `JobsRepository`, `HRContactsRepository`, `Queue`, and `fs` helpers.
        3. Write edge-case tests for ban detection and auth flow.
        4. Run `npm test` and ensure all new tests pass.

**Open Questions**
1. Нужно ли покрыть `ScrapeProcessor` и BullMQ `WorkerHost` поведение тоже? Если да, я добавлю отдельный набор тестов.
2. Предпочтительнее ли использовать реальные Nest `TestingModule`-конфигурации или простые unit-тесты на моках?  
