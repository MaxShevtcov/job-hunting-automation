# Plan: Phase 3 — Scrapers

**Created:** 2026-05-05
**Status:** Ready for Atlas Execution
**Depends on:** Phase 2 (Data Layer) ✅ Complete

## Summary

Реализует 4 источника вакансий в порядке возрастания сложности:
**Telegram-каналы → hh.ru API → Habr Карьера (Playwright) → LinkedIn (Playwright)** — плюс BullMQ-процессоры с cron-расписанием. Telegram-каналы реализуются первыми: gramjs уже в стеке, zero-ban-risk, быстрый старт для наполнения базы вакансий пока ставится Playwright.

---

## Стратегическое решение: почему Telegram-каналы первыми

| Критерий | Telegram-каналы | hh.ru API | Playwright (LinkedIn/Habr) |
|---|---|---|---|
| Сложность реализации | ★☆☆ | ★★☆ | ★★★ |
| Риск бана | Нет | Нет | Высокий (LinkedIn) / Низкий (Habr) |
| Зависимости | gramjs (уже есть) | axios | Playwright + StealthPlugin + install |
| Покрытие вакансий | Агрегаторы (HH+LinkedIn+Habr) | hh.ru only | По платформе |
| HR-контакты | ❌ | ❌ | ✅ (LinkedIn only) |
| Скорость данных | Реальное время | Polling | Polling |

**Вывод:** Telegram-каналы дают наполнение базы **немедленно** без browser-setup, покрывают все платформы сразу через агрегаторов (каналы типа `@python_jobs`, `@backend_jobs`, `@dev_jobs_ru`). Playwright LinkedIn — самый сложный, реализуется последним.

---

## Context & Analysis

**Existing infrastructure:**
- `src/config/configuration.ts` — `telegramMtprotoConfig` (apiId, apiHash, session), `linkedinConfig`, `hhConfig`, `linkedinConfig`
- `src/jobs/jobs.repository.ts` — `upsert()` по `[source, sourceId]` готов к scraping-дедупликации
- `src/app.module.ts` — `BullModule`, `ScheduleModule` уже зарегистрированы
- Enum `JobSource` — `{ LINKEDIN, HH, HABR }` — нужно добавить `TELEGRAM`

**New env vars needed:**
```
# Telegram job channels (comma-separated @usernames or -100xxx IDs)
TELEGRAM_JOB_CHANNELS=python_jobs,backend_jobs,dev_jobs_ru,devops_jobs_ru
```

**New config namespace needed:** `telegramChannels` в `configuration.ts`

---

## Implementation Phases

### Phase 3.0: JobSource.TELEGRAM + migration

**Objective:** Добавить значение `telegram` в PostgreSQL enum до реализации скрапера.

**Files to modify:**
- `src/jobs/enums/job-source.enum.ts`

**Steps:**

```typescript
// src/jobs/enums/job-source.enum.ts
export enum JobSource {
  LINKEDIN = 'linkedin',
  HH = 'hh',
  HABR = 'habr',
  TELEGRAM = 'telegram',  // ← add
}
```

**Generate migration:**
```bash
npm run migration:generate -- --dataSource .\src\database\data-source.ts src\database\migrations\AddTelegramJobSource
```

**Acceptance Criteria:**
- [ ] `jobs_source_enum` в PostgreSQL содержит `'telegram'`
- [ ] Старые данные не затронуты

---

### Phase 3.1: TelegramChannelScraper

**Objective:** Читать публичные Telegram-каналы через gramjs MTProto, извлекать структурированные данные вакансий с помощью GPT-4o.

**New env:**
```
TELEGRAM_JOB_CHANNELS=python_jobs,backend_jobs,devops_jobs_ru
```

**Files to Create:**
- `src/config/configuration.ts` — добавить `telegramChannelsConfig`
- `src/config/validation.schema.ts` — добавить `TELEGRAM_JOB_CHANNELS`
- `src/scrapers/telegram/telegram-channel.scraper.ts`
- `src/scrapers/telegram/dto/channel-job.dto.ts`

**Key implementation:**

```typescript
// src/scrapers/telegram/telegram-channel.scraper.ts
@Injectable()
export class TelegramChannelScraper {
  private readonly logger = new Logger(TelegramChannelScraper.name);

  constructor(
    @Inject(telegramMtprotoConfig.KEY)
    private readonly mtprotoConfig: ConfigType<typeof telegramMtprotoConfig>,
    @Inject(telegramChannelsConfig.KEY)
    private readonly channelsConfig: ConfigType<typeof telegramChannelsConfig>,
    private readonly jobsRepository: JobsRepository,
  ) {}

  // Вызывается из BullMQ processor
  async scrapeAll(): Promise<number> {
    const client = new TelegramClient(
      new StringSession(this.mtprotoConfig.session),
      this.mtprotoConfig.apiId,
      this.mtprotoConfig.apiHash,
      { connectionRetries: 3 },
    );
    await client.connect();

    let savedCount = 0;
    for (const channel of this.channelsConfig.channels) {
      try {
        savedCount += await this.scrapeChannel(client, channel);
      } catch (error) {
        this.logger.warn(`Failed to scrape channel ${channel}: ${error.message}`);
        // Никогда не бросаем — продолжаем следующий канал
      }
    }

    await client.disconnect();
    return savedCount;
  }

  private async scrapeChannel(client: TelegramClient, channelUsername: string): Promise<number> {
    // Получаем последние 50 сообщений за последние 2ч
    const messages = await client.getMessages(channelUsername, {
      limit: 50,
      offsetDate: Math.floor((Date.now() - 2 * 3600_000) / 1000),
    });

    let count = 0;
    for (const message of messages) {
      const text = message.text;
      if (!text || text.length < 50) continue;

      const parsed = await this.parseJobPost(text, channelUsername);
      if (!parsed) continue;

      await this.jobsRepository.upsert({
        source: JobSource.TELEGRAM,
        sourceId: String(message.id),
        url: `https://t.me/${channelUsername}/${message.id}`,
        title: parsed.title,
        company: parsed.company ?? channelUsername,
        description: text,
        requirements: parsed.requirements,
        salary: parsed.salary,
        scrapedAt: new Date(),
      });
      count++;
    }
    return count;
  }

  private async parseJobPost(text: string, channel: string): Promise<ChannelJobDto | null> {
    // LLM-парсинг: извлечь title/company/salary/requirements из raw-текста
    // Используется в Phase 3.1, до реализации OpenAIService (Phase 4)
    // Заглушка: простая эвристика по ключевым словам, полный LLM в Phase 4
    const titleMatch = text.match(/^(.{10,80})(?:\n|$)/);
    if (!titleMatch) return null;
    return {
      title: titleMatch[1].trim(),
      company: null,
      requirements: null,
      salary: text.match(/[\d\s]+[₽$]|зп|salary/i)?.[0] ?? null,
    };
  }
}
```

> **Примечание:** `parseJobPost` в Phase 3.1 реализует эвристику. В Phase 4 (после `OpenAIService`) заменяется на LLM-парсинг через structured output.

**Acceptance Criteria:**
- [ ] `scrapeAll()` не бросает при недоступном канале
- [ ] Дедупликация через `upsert([source, sourceId])` — повторный запуск не создаёт дубликатов
- [ ] `client.disconnect()` вызывается в `finally`
- [ ] `TELEGRAM_SESSION` не логируется

---

### Phase 3.2: HhApiService

**Objective:** Официальный REST API hh.ru — поиск вакансий с фильтрацией и пагинацией.

**Files to Create:**
- `src/scrapers/hh/hh-api.service.ts`

**Key implementation:**

```typescript
// src/scrapers/hh/hh-api.service.ts
@Injectable()
export class HhApiService {
  private readonly logger = new Logger(HhApiService.name);
  private readonly baseUrl: string;

  constructor(
    @Inject(hhConfig.KEY) private readonly config: ConfigType<typeof hhConfig>,
    private readonly httpService: HttpService,
    private readonly jobsRepository: JobsRepository,
  ) {
    this.baseUrl = this.config.apiBaseUrl;
  }

  async scrapeVacancies(searchText: string, areaId = 1): Promise<number> {
    let page = 0;
    let totalSaved = 0;

    while (true) {
      const response = await this.httpService.axiosRef.get(`${this.baseUrl}/vacancies`, {
        headers: { Authorization: `Bearer ${this.config.accessToken}` },
        params: { text: searchText, area: areaId, per_page: 100, page },
      });

      const items: HhVacancy[] = response.data.items ?? [];
      if (items.length === 0) break;

      for (const item of items) {
        await this.jobsRepository.upsert({
          source: JobSource.HH,
          sourceId: item.id,
          url: item.alternate_url,
          title: item.name,
          company: item.employer?.name ?? '',
          salary: this.formatSalary(item.salary),
          scrapedAt: new Date(),
        });
        totalSaved++;
      }

      if (page >= response.data.pages - 1) break;
      page++;
    }

    return totalSaved;
  }

  // GET /vacancies/{id} — полное описание с requirements
  async enrichVacancy(sourceId: string): Promise<void> {
    const response = await this.httpService.axiosRef.get(`${this.baseUrl}/vacancies/${sourceId}`, {
      headers: { Authorization: `Bearer ${this.config.accessToken}` },
    });
    const v = response.data;
    await this.jobsRepository.upsert({
      source: JobSource.HH,
      sourceId: v.id,
      url: v.alternate_url,
      title: v.name,
      company: v.employer?.name ?? '',
      description: v.description,
      requirements: v.snippet?.requirement ?? null,
      salary: this.formatSalary(v.salary),
      scrapedAt: new Date(),
    });
  }

  private formatSalary(salary: HhSalary | null): string | null {
    if (!salary) return null;
    const { from, to, currency } = salary;
    if (from && to) return `${from}–${to} ${currency}`;
    if (from) return `от ${from} ${currency}`;
    if (to) return `до ${to} ${currency}`;
    return null;
  }
}
```

**Module:** `src/scrapers/hh/hh-scraper.module.ts` — импортирует `HttpModule`, `JobsModule`.

**Acceptance Criteria:**
- [ ] Пагинация до последней страницы API
- [ ] 401 → warn-лог, не бросает (токен мог истечь)
- [ ] `accessToken` не логируется

---

### Phase 3.3: PlaywrightService + HabrScraper

**Objective:** Singleton Playwright-браузер (stealth) + скрапер Habr Карьера — более мягкая anti-bot защита, хорошая тренировка перед LinkedIn.

**Files to Create:**
- `src/scrapers/playwright/playwright.service.ts`
- `src/scrapers/habr/habr.scraper.ts`

**PlaywrightService** — ровно по шаблону из `playwright-scraping.instructions.md`:

```typescript
@Injectable()
export class PlaywrightService implements OnModuleInit, OnModuleDestroy {
  private browser: Browser | null = null;

  async onModuleInit(): Promise<void> {
    const chromium = addExtra(playwrightChromium);
    chromium.use(StealthPlugin());
    this.browser = await chromium.launch({ headless: true });
  }

  async onModuleDestroy(): Promise<void> {
    await this.browser?.close();
  }

  async newContext(storageState?: string): Promise<BrowserContext> {
    if (!this.browser) throw new Error('Browser not initialized');
    return this.browser.newContext({
      userAgent: this.randomUserAgent(),
      locale: 'ru-RU',
      timezoneId: 'Europe/Moscow',
      viewport: { width: 1366 + Math.floor(Math.random() * 200), height: 768 },
      storageState: storageState ?? undefined,
    });
  }

  private randomUserAgent(): string {
    const agents = [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1 Safari/605.1',
    ];
    return agents[Math.floor(Math.random() * agents.length)];
  }
}
```

**HabrScraper:**

```typescript
@Injectable()
export class HabrScraper {
  constructor(
    private readonly playwright: PlaywrightService,
    private readonly jobsRepository: JobsRepository,
  ) {}

  async scrapeVacancies(searchQuery: string): Promise<number> {
    const context = await this.playwright.newContext();
    let count = 0;

    try {
      const page = await context.newPage();

      await page.goto(`https://career.habr.com/vacancies?q=${encodeURIComponent(searchQuery)}&type=all`);
      await humanDelay();

      if (await detectBan(page)) {
        this.logger.warn('Habr ban detected');
        return 0;
      }

      // Parse job cards, paginate, upsert to DB
      // ...

    } finally {
      await context.close();  // обязательно в finally
    }

    return count;
  }
}
```

**Acceptance Criteria:**
- [ ] `context.close()` в `finally` — всегда
- [ ] `humanDelay()` между каждым действием
- [ ] Ban detection → return 0, не throw
- [ ] PlaywrightService — один на всё приложение (singleton)

---

### Phase 3.4: LinkedInScraper

**Objective:** Playwright scraper LinkedIn — вакансии + HR-контакты (самый сложный источник).

**Files to Create:**
- `src/scrapers/linkedin/linkedin.scraper.ts`

**Ключевые особенности vs Habr:**
- Session persistence: `linkedin-session.json` (`.gitignore` уже покрывает)
- HR-контакт извлекается со страницы компании/HR через People search
- Дополнительный check сессии перед каждым запуском

```typescript
@Injectable()
export class LinkedInScraper {
  private readonly sessionPath = 'linkedin-session.json';

  async scrapeVacancies(keywords: string, location = 'Russia'): Promise<number> {
    const storageState = existsSync(this.sessionPath) ? this.sessionPath : undefined;
    const context = await this.playwright.newContext(storageState);

    try {
      const page = await context.newPage();

      if (!storageState) {
        await this.login(page);
        await context.storageState({ path: this.sessionPath });
      }

      // Validate session still active
      await page.goto('https://www.linkedin.com/feed/');
      await humanDelay();
      if (await detectBan(page) || page.url().includes('login')) {
        this.logger.warn('LinkedIn session expired — re-login required');
        unlinkSync(this.sessionPath);  // удаляем протухшую сессию
        return 0;
      }

      // Scrape jobs list → individual job pages → extract HR contact
      // ...

    } finally {
      await context.close();
    }

    return 0; // placeholder, реализация в теле
  }
}
```

**HR-контакт:**
```typescript
// После сохранения Job → пытаемся найти HR
const hrContact = await this.extractHrContact(page, job.company);
if (hrContact) {
  await this.hrContactsRepository.save({
    jobId: job.id,
    name: hrContact.name,
    linkedinUrl: hrContact.profileUrl,
    company: job.company,
  });
}
```

**Acceptance Criteria:**
- [ ] `linkedin-session.json` не попадает в git
- [ ] Повторный запуск переиспользует сессию без re-login
- [ ] Протухшая сессия → удалить файл + warn-лог + return 0
- [ ] HR-контакты сохраняются в `hr_contacts` с FK на `jobs`

---

### Phase 3.5: ScrapersModule + BullMQ Processors + Cron

**Objective:** Упаковать всё в один модуль и подключить к очереди с расписанием.

**Files to Create:**
- `src/scrapers/scrapers.module.ts`
- `src/queue/processors/scrape.processor.ts`

**ScrapersModule:**

```typescript
@Module({
  imports: [
    HttpModule,
    JobsModule,
    HRContactsModule,
    BullModule.registerQueue({ name: 'scraper' }),
  ],
  providers: [
    PlaywrightService,
    TelegramChannelScraper,
    HhApiService,
    HabrScraper,
    LinkedInScraper,
  ],
  exports: [
    TelegramChannelScraper,
    HhApiService,
    HabrScraper,
    LinkedInScraper,
  ],
})
export class ScrapersModule {}
```

**ScrapeProcessor:**

```typescript
// src/queue/processors/scrape.processor.ts
@Processor('scraper')
export class ScrapeProcessor {
  constructor(
    private readonly telegramScraper: TelegramChannelScraper,
    private readonly hhApi: HhApiService,
    private readonly habrScraper: HabrScraper,
    private readonly linkedinScraper: LinkedInScraper,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  @Process('scrape-telegram')
  async scrapeTelegram(job: Job): Promise<void> {
    const count = await this.telegramScraper.scrapeAll();
    this.logger.log(`Telegram: saved ${count} jobs`);
    if (count > 0) this.eventEmitter.emit('job.found', { source: 'telegram', count });
  }

  @Process('scrape-hh')
  async scrapeHh(job: Job): Promise<void> {
    const { keywords } = job.data as { keywords: string };
    const count = await this.hhApi.scrapeVacancies(keywords);
    if (count > 0) this.eventEmitter.emit('job.found', { source: 'hh', count });
  }

  @Process('scrape-habr')
  async scrapeHabr(job: Job): Promise<void> {
    const count = await this.habrScraper.scrapeVacancies(job.data.keywords);
    if (count > 0) this.eventEmitter.emit('job.found', { source: 'habr', count });
  }

  @Process('scrape-linkedin')
  async scrapeLinkedin(job: Job): Promise<void> {
    const count = await this.linkedinScraper.scrapeVacancies(job.data.keywords, job.data.location);
    if (count > 0) this.eventEmitter.emit('job.found', { source: 'linkedin', count });
  }
}
```

**Cron Scheduler:**

```typescript
// src/queue/processors/scraper-scheduler.service.ts
@Injectable()
export class ScraperSchedulerService {
  constructor(@InjectQueue('scraper') private readonly scraperQueue: Queue) {}

  @Cron('0 */2 * * *')   // каждые 2ч
  async scheduleTelegram(): Promise<void> {
    await this.scraperQueue.add('scrape-telegram', {});
  }

  @Cron('0 */2 * * *')
  async scheduleHh(): Promise<void> {
    await this.scraperQueue.add('scrape-hh', { keywords: 'backend разработчик' });
  }

  @Cron('0 */4 * * *')  // каждые 4ч
  async scheduleHabr(): Promise<void> {
    await this.scraperQueue.add('scrape-habr', { keywords: 'backend' });
  }

  @Cron('0 */6 * * *')  // каждые 6ч
  async scheduleLinkedin(): Promise<void> {
    await this.scraperQueue.add('scrape-linkedin', { keywords: 'backend engineer', location: 'Russia' });
  }
}
```

**Update `src/app.module.ts`:** добавить `ScrapersModule`, `QueueModule` (с `ScrapeProcessor`, `ScraperSchedulerService`).

**Acceptance Criteria:**
- [ ] `npm run build` — 0 ошибок TypeScript
- [ ] `docker-compose up && npm run start:dev` — ProcessorService подхватывает очереди
- [ ] Каждый процессор: ошибка scraper не бросает наружу (catch + warn-лог)
- [ ] `job.found` event эмитится после каждого успешного scraping

---

## Порядок выполнения

```
3.0 (enum + migration) → 3.1 (Telegram) → 3.2 (HH API) → 3.3 (PlaywrightService + Habr) → 3.4 (LinkedIn) → 3.5 (Module + Queue)
```

3.1 и 3.2 **независимы**, могут выполняться параллельно.
3.4 зависит от 3.3 (нужен `PlaywrightService`).

---

## Open Questions

1. **Какие Telegram-каналы мониторить?**
   - Нужны конкретные username-ы в `TELEGRAM_JOB_CHANNELS`
   - Примеры: `python_jobs`, `backend_jobs`, `devops_jobs_ru`, `golang_jobs`, `nodejs_jobs_ru`
   - **Рекомендация:** Вынести в env var — каждый пользователь настраивает под свою специализацию

2. **LLM-парсинг Telegram-постов в Phase 3.1?**
   - **Option A:** Эвристика (regex) в Phase 3.1, LLM в Phase 4 после `OpenAIService`
   - **Option B:** Сразу LLM, требует Phase 4 выполниться сначала
   - **Recommendation:** Option A — эвристика сохраняет полный текст в `description`, LLM улучшает в Phase 4

3. **Стоит ли добавить hh.ru refresh token flow?**
   - Access token hh.ru живёт 2 недели, потом нужен refresh
   - **Recommendation:** В Phase 3.2 — простая обработка 401 (warn + skip), полный OAuth2 refresh в Phase 7 (REST API)

4. **Keywords для scraping — конфиг или UI?**
   - **Option A:** Hardcoded в env/config
   - **Option B:** Таблица в БД (управляется через REST API Phase 7)
   - **Recommendation:** Option A для Phase 3 — env var `SCRAPER_KEYWORDS=backend,python,DevOps`

---

## Risks & Mitigation

- **Risk:** LinkedIn меняет DOM → селекторы ломаются
  - **Mitigation:** Только ARIA roles и `data-testid`, никаких CSS-пути; бан detection возвращает 0, не throw
- **Risk:** Telegram FloodWaitError при чтении каналов
  - **Mitigation:** Catch `FloodWaitError`, `await sleep(error.seconds * 1000)`, retry once
- **Risk:** hh.ru access token истёк
  - **Mitigation:** 401 → warn-лог, `return 0`; ротация токена вручную до Phase 7
- **Risk:** gramjs сессия используется одновременно Telegram-скрапером и CommunicationService (Phase 5)
  - **Mitigation:** Scraper создаёт **новый** `TelegramClient` per-job (не singleton), Communication использует отдельный singleton. Оба шарят один `TELEGRAM_SESSION` — MTProto поддерживает несколько соединений на одну сессию

## Success Criteria

- [ ] `npm run build` — 0 ошибок
- [ ] Telegram-каналы: `scrapeAll()` сохраняет >0 вакансий в `jobs` (при наличии TELEGRAM_SESSION)
- [ ] HH API: `/vacancies?text=backend` → записи в БД с `source = 'hh'`
- [ ] Habr: Playwright открывает страницу, парсит карточки, закрывает контекст
- [ ] LinkedIn: Session переиспользуется между запусками
- [ ] Повторный запуск любого scraper — 0 дубликатов (upsert идемпотентен)
- [ ] `job.found` event → Phase 4 может начать `adapt-resume`

## Notes for Atlas

- **Порядок строго**: 3.0 → (3.1 || 3.2) → 3.3 → 3.4 → 3.5
- **npm run playwright:install** нужно запустить перед 3.3 — устанавливает Chromium
- Добавить `TELEGRAM_JOB_CHANNELS` и `SCRAPER_KEYWORDS` в `.env.example`
- `linkedin-session.json` уже должен быть в `.gitignore` — проверить перед 3.4
- **gramjs два соединения:** scraper = `new TelegramClient(...)` per-job (создаёт/закрывает); communication (Phase 5) = singleton через `GramjsService`. Оба используют тот же `TELEGRAM_SESSION` строку — это нормально для MTProto
- Phase 4 (`OpenAIService`) нужна для полноценного LLM-парсинга Telegram-постов, но Phase 3.1 работает без неё через эвристику
