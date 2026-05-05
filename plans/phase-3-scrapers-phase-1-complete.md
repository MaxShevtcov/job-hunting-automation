## Phase 1 Complete: Phase 3 — Scrapers

Реализованы источники вакансий для Telegram, hh.ru, Habr и LinkedIn; добавлен модуль скрапинга и очередь обработчиков для запуска Cron-задач.

**Files created/changed:**
- src/app.module.ts
- src/config/configuration.ts
- src/config/validation.schema.ts
- src/jobs/enums/job-source.enum.ts
- src/database/migrations/1780000000000-AddTelegramJobSource.ts
- src/scrapers/scrapers.module.ts
- src/scrapers/telegram/telegram-channel.scraper.ts
- src/scrapers/telegram/dto/channel-job.dto.ts
- src/scrapers/hh/hh-api.service.ts
- src/scrapers/hh/hh-scraper.module.ts
- src/scrapers/playwright/playwright.service.ts
- src/scrapers/habr/habr.scraper.ts
- src/scrapers/linkedin/linkedin.scraper.ts
- src/queue/processors/scrape.processor.ts
- src/queue/processors/scraper-scheduler.service.ts
- .env.example
- .gitignore
- package.json
- package-lock.json
- plans/phase-3-scrapers-plan.md

**Functions created/changed:**
- TelegramChannelScraper.scrapeAll
- HhApiService.scrapeVacancies
- HhApiService.enrichVacancy
- PlaywrightService.newContext
- HabrScraper.scrapeVacancies
- LinkedInScraper.scrapeVacancies
- ScrapeProcessor.process
- ScraperSchedulerService.scheduleTelegram
- ScraperSchedulerService.scheduleHh
- ScraperSchedulerService.scheduleHabr
- ScraperSchedulerService.scheduleLinkedin

**Tests created/changed:**
- None in this phase; existing tests continue to pass.

**Review Status:** APPROVED

**Git Commit Message:**
feat: add scraper infrastructure for Telegram, hh.ru, Habr, and LinkedIn

- add Telegram channel scraping service and config
- implement hh.ru REST API scraper and module
- add Playwright service and Habr/LinkedIn scraper skeletons
- wire scraper queue processor and cron scheduler
- add migration for Telegram job source
