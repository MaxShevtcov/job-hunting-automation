# Plan: Phase 6 — Application Lifecycle

**Created:** 2026-05-06
**Status:** Ready for Atlas Execution
**Depends on:** Phase 3 (Scrapers), Phase 4 (AI Layer), Phase 5 (Communication)

---

## Summary

Фаза реализует три вещи:
1. **`ApplicationsService`** — конечный автомат статусов заявок + обработчики событий, замыкающие цепочку `job.found → adapt-resume → generate-cover-letter → send-message`.
2. **Дописанные обработчики событий** в `CommunicationService` для `communication.approve` / `communication.reject`, а также обновление статуса `REPLIED` при входящих сообщениях.
3. **`CorrespondenceEmbedService`** — периодическая вставка переписки в Qdrant-коллекцию `correspondence` (RAG).

---

## Context & Analysis

### Что уже есть

| Элемент | Файл | Состояние |
|---|---|---|
| `ApplicationStatus` enum | `src/applications/enums/application-status.enum.ts` | `DRAFT \| PENDING \| APPLIED \| REPLIED \| OFFERED \| REJECTED` |
| `ApplicationsRepository` | `src/applications/applications.repository.ts` | `findById`, `findByStatus`, `findByHrContactUsernames`, `findWithRelations`, `updateStatus`, `updateResume`, `updateDraft`, `updateCoverLetter` |
| `CorrespondenceRepository` | `src/applications/correspondence.repository.ts` | `findById`, `findByApplicationId`, `findUnembedded`, `create`, `markEmbedded` |
| `JobsRepository` | `src/jobs/jobs.repository.ts` | `findById`, `findBySource`, `upsert`, `updateStatus`, `findPaginated` — нет `findByStatus(status)` |
| `AiProcessor` | `src/queue/processors/ai.processor.ts` | обрабатывает `adapt-resume` + `generate-cover-letter`, **эмитирует** `application.ready` — **никто не слушает** |
| `ScrapeProcessor` | `src/queue/processors/scrape.processor.ts` | **эмитирует** `job.found` с `{source, count}` — **никто не слушает** |
| `CommunicationService` | `src/communication/communication.service.ts` | `initiateCommunication`, `approveAndSend`, `reject`, `checkInbox` — **нет `@OnEvent` обработчиков** для `communication.approve` / `communication.reject` |
| `TelegramBotService` | `src/telegram/telegram-bot.service.ts` | **эмитирует** `communication.approve` и `communication.reject` — **никто не слушает** |
| `RagService` | `src/ai/rag/rag.service.ts` | `embedAndUpsert(collection, text, metadata)`, `similaritySearch(collection, query)` |
| `check-inbox` cron | — | **Отсутствует** в `ScraperSchedulerService` |

### Что отсутствует

- `ApplicationsService` — не существует (ни сервиса, ни тестов)
- Связь `job.found` → создание Application → enqueue `adapt-resume`
- Связь `application.ready` → enqueue `send-message` в `communication` очередь
- Обработка `communication.approve` / `communication.reject` в `CommunicationService`
- Обновление Application до `REPLIED` при входящем сообщении от HR
- `CorrespondenceEmbedService` — не существует
- `check-inbox` cron в планировщике
- `JobsRepository.findByStatus()` — отсутствует

### Анализ зависимостей (без кольцевых)

```
ApplicationsModule
  └─ imports: JobsModule, BullModule.registerQueue('ai', 'communication')
  └─ provides: ApplicationsService
  └─ exports: ApplicationsRepository, CorrespondenceRepository, ApplicationsService

AiModule (уже импортирует ApplicationsModule)
  └─ provides: CorrespondenceEmbedService (новый)

CommunicationModule (уже импортирует ApplicationsModule)
  └─ CommunicationService: добавить @OnEvent handlers
```

Кольцо `ApplicationsModule → AiModule` **не возникает** — `CorrespondenceEmbedService` добавляется в `AiModule`, который уже импортирует `ApplicationsModule`.

---

## Relevant Files

| Файл | Изменение |
|---|---|
| `src/jobs/jobs.repository.ts` | Добавить `findByStatus(status)` |
| `src/applications/applications.module.ts` | Импорт `JobsModule`, `BullModule.registerQueue('ai', 'communication')`, добавить `ApplicationsService` |
| `src/applications/applications.service.ts` | **Создать** |
| `src/applications/applications.service.spec.ts` | **Создать** |
| `src/communication/communication.service.ts` | Добавить `@OnEvent('communication.approve')`, `@OnEvent('communication.reject')`; обновление `REPLIED` в `checkInbox` |
| `src/communication/communication.service.spec.ts` | Дополнить тестами |
| `src/ai/correspondence-embed.service.ts` | **Создать** |
| `src/ai/correspondence-embed.service.spec.ts` | **Создать** |
| `src/ai/ai.module.ts` | Добавить `CorrespondenceEmbedService` |
| `src/queue/processors/scraper-scheduler.service.ts` | Добавить `check-inbox` cron |
| `src/queue/processors/scraper-scheduler.service.spec.ts` | Дополнить тестом |

---

## Implementation Phases

### Phase 6.1: JobsRepository — метод findByStatus

**Objective:** `ApplicationsService` должен находить вакансии со статусом `NEW` для создания заявок.

**Files to Modify:**
- `src/jobs/jobs.repository.ts` — добавить `findByStatus(status: JobStatus): Promise<Job[]>`
- `src/jobs/jobs.repository.spec.ts` — добавить тест

**Steps:**
1. В `jobs.repository.ts` после `findBySource` добавить:
   ```typescript
   findByStatus(status: JobStatus): Promise<Job[]> {
     return this.repo.find({ where: { status }, order: { scrapedAt: 'DESC' } });
   }
   ```
2. В `jobs.repository.spec.ts` добавить тест: `findByStatus('new')` возвращает мок-данные.

**Acceptance Criteria:**
- [ ] Метод компилируется без ошибок
- [ ] Тест проходит

---

### Phase 6.2: ApplicationsService — конечный автомат + event handlers

**Objective:** Сервис, который прослушивает `job.found`, создаёт Application + enqueue `adapt-resume`; и прослушивает `application.ready`, enqueue `send-message`.

**Files to Create:**
- `src/applications/applications.service.ts`
- `src/applications/applications.service.spec.ts`

**Files to Modify:**
- `src/applications/applications.module.ts`

**Interface `ApplicationsService`:**
```typescript
// Обработчики событий
@OnEvent('job.found')
async handleJobFound(payload: { source: string; count: number }): Promise<void>

@OnEvent('application.ready')
async handleApplicationReady(payload: { applicationId: string }): Promise<void>

// Публичные методы для смены статуса
async createFromJob(jobId: string): Promise<Application>
async transitionTo(applicationId: string, status: ApplicationStatus): Promise<void>
```

**Детали `handleJobFound`:**
```typescript
@OnEvent('job.found')
async handleJobFound({ source, count }: { source: string; count: number }): Promise<void> {
  try {
    const newJobs = await this.jobsRepository.findByStatus(JobStatus.NEW);
    for (const job of newJobs) {
      const application = await this.createFromJob(job.id);
      await this.jobsRepository.updateStatus(job.id, JobStatus.MATCHED);
      await this.aiQueue.add('adapt-resume', { applicationId: application.id });
    }
  } catch (err) {
    this.logger.error({ err }, 'Failed to handle job.found');
  }
}
```

**Детали `createFromJob`:**
```typescript
async createFromJob(jobId: string): Promise<Application> {
  const resume = await this.resumesRepository.findLatest();
  return this.applicationsRepository.create({
    jobId,
    resumeId: resume?.id ?? null,
    status: ApplicationStatus.PENDING,
  });
}
```
> Примечание: нужно добавить метод `create` в `ApplicationsRepository`.

**Детали `handleApplicationReady`:**
```typescript
@OnEvent('application.ready')
async handleApplicationReady({ applicationId }: { applicationId: string }): Promise<void> {
  try {
    await this.communicationQueue.add('send-message', { applicationId });
  } catch (err) {
    this.logger.error({ err }, 'Failed to handle application.ready');
  }
}
```

**Обновление ApplicationsModule:**
```typescript
@Module({
  imports: [
    TypeOrmModule.forFeature([Application, Correspondence]),
    JobsModule,
    ResumesModule,
    BullModule.registerQueue({ name: 'ai' }),
    BullModule.registerQueue({ name: 'communication' }),
  ],
  providers: [ApplicationsRepository, CorrespondenceRepository, ApplicationsService],
  exports: [ApplicationsRepository, CorrespondenceRepository, ApplicationsService],
})
```

**Добавление `create` в `ApplicationsRepository`:**
```typescript
create(data: Partial<Application>): Promise<Application> {
  return this.repo.save(this.repo.create(data));
}
```

**Тесты (`applications.service.spec.ts`):**
- `handleJobFound` с 2 NEW вакансиями → создаёт 2 Application, дважды вызывает `aiQueue.add('adapt-resume')`
- `handleJobFound` без вакансий → ничего не добавляет в очередь
- `handleJobFound` при ошибке → не выбрасывает (логирует)
- `handleApplicationReady` → вызывает `communicationQueue.add('send-message', { applicationId })`
- `handleApplicationReady` при ошибке → не выбрасывает (логирует)
- `createFromJob` → вызывает `resumesRepository.findLatest()` и `applicationsRepository.create()`

**Acceptance Criteria:**
- [ ] `ApplicationsService` компилируется
- [ ] Все тесты проходят
- [ ] `ApplicationsModule` не вызывает кольцевых зависимостей

---

### Phase 6.3: CommunicationService — обработка approve/reject и REPLIED

**Objective:** Замкнуть цепочку: `communication.approve` / `communication.reject` → вызов `CommunicationService`; при `checkInbox` обновлять статус `REPLIED`.

**Files to Modify:**
- `src/communication/communication.service.ts`
- `src/communication/communication.service.spec.ts`

**Изменения в `CommunicationService`:**

1. Добавить `@OnEvent('communication.approve')`:
```typescript
@OnEvent('communication.approve')
async handleApprove(payload: { applicationId: string; approvedText?: string }): Promise<void> {
  try {
    await this.approveAndSend(payload.applicationId, payload.approvedText);
  } catch (err) {
    this.logger.error({ err }, `Failed to handle communication.approve for ${payload.applicationId}`);
  }
}
```

2. Добавить `@OnEvent('communication.reject')`:
```typescript
@OnEvent('communication.reject')
async handleReject(payload: { applicationId: string }): Promise<void> {
  try {
    await this.reject(payload.applicationId);
  } catch (err) {
    this.logger.error({ err }, `Failed to handle communication.reject for ${payload.applicationId}`);
  }
}
```

3. В `checkInbox()` — после сохранения `Correspondence` обновлять статус Application до `REPLIED`:
```typescript
await this.correspondenceRepository.create({ ... direction: IN ... });
await this.applicationsRepository.updateStatus(application.id, ApplicationStatus.REPLIED);
```

**Импорты:** Добавить `Logger` и `OnEvent` из `@nestjs/event-emitter`.

**Дополнительные тесты:**
- `handleApprove` → вызывает `approveAndSend(applicationId, approvedText)`
- `handleApprove` при ошибке → не выбрасывает
- `handleReject` → вызывает `reject(applicationId)`
- `checkInbox` → при входящем сообщении обновляет статус до `REPLIED`

**Acceptance Criteria:**
- [ ] `communication.approve` обрабатывается без exception
- [ ] `communication.reject` обрабатывается без exception
- [ ] После `checkInbox` Application переходит в `REPLIED`
- [ ] Все тесты проходят

---

### Phase 6.4: check-inbox cron в ScraperSchedulerService

**Objective:** BullMQ `communication` очередь уже имеет обработчик `check-inbox`, но джоб никогда не добавляется по расписанию.

**Files to Modify:**
- `src/queue/processors/scraper-scheduler.service.ts` — добавить `@InjectQueue('communication')` и cron-метод
- `src/queue/processors/scraper-scheduler.service.spec.ts` — добавить тест

**Изменения:**
```typescript
constructor(
  @InjectQueue('scraper') private readonly scraperQueue: Queue,
  @InjectQueue('communication') private readonly communicationQueue: Queue,
) {}

@Cron('*/30 * * * *')
async scheduleCheckInbox(): Promise<void> {
  await this.communicationQueue.add('check-inbox', {});
}
```

> Убедиться, что `BullModule.registerQueue({ name: 'communication' })` добавлен в `ScrapersModule` (или вынести `ScraperSchedulerService` в отдельный `SchedulerModule`). На текущем этапе: добавить в `ScrapersModule`.

**Тест:**
- `scheduleCheckInbox` → `communicationQueue.add('check-inbox', {})` вызывается.

**Acceptance Criteria:**
- [ ] Cron запускается каждые 30 минут
- [ ] Тест проходит

---

### Phase 6.5: CorrespondenceEmbedService — RAG embed переписки

**Objective:** Периодически вставлять непроиндексированные записи `Correspondence` в Qdrant-коллекцию `correspondence`.

**Files to Create:**
- `src/ai/correspondence-embed.service.ts`
- `src/ai/correspondence-embed.service.spec.ts`

**Files to Modify:**
- `src/ai/ai.module.ts` — добавить `CorrespondenceEmbedService`

**Interface:**
```typescript
@Injectable()
export class CorrespondenceEmbedService {
  constructor(
    private readonly correspondenceRepository: CorrespondenceRepository,
    private readonly ragService: RagService,
  ) {}

  @Cron('*/15 * * * *')
  async embedPending(): Promise<void> {
    const unembedded = await this.correspondenceRepository.findUnembedded();
    for (const item of unembedded) {
      try {
        await this.ragService.embedAndUpsert(
          QDRANT_COLLECTIONS.correspondence,
          item.content,
          { correspondenceId: item.id, applicationId: item.applicationId, direction: item.direction },
        );
        await this.correspondenceRepository.markEmbedded(item.id);
      } catch (err) {
        this.logger.warn(`Failed to embed correspondence ${item.id}: ${String(err)}`);
      }
    }
  }
}
```

**Почему в `AiModule`:** `AiModule` уже импортирует `ApplicationsModule` (который экспортирует `CorrespondenceRepository`) и предоставляет `RagService`. Размещение здесь не создаёт кольцевых зависимостей.

**Обновление `AiModule`:**
```typescript
providers: [
  // ... existing ...
  CorrespondenceEmbedService,
],
exports: [
  // ... existing ...
  CorrespondenceEmbedService,
],
```

**Тесты:**
- `embedPending` при 2 непроиндексированных записях → `ragService.embedAndUpsert` вызывается 2 раза → `markEmbedded` вызывается 2 раза
- `embedPending` при ошибке в одной записи → продолжает и обрабатывает остальные
- `embedPending` без записей → ничего не делает

**Acceptance Criteria:**
- [ ] Cron запускается каждые 15 минут
- [ ] Ошибка embed одной записи не прерывает пакет
- [ ] `embeddedAt` проставляется после успешной вставки
- [ ] Все тесты проходят

---

## Open Questions

1. **Дублирование Application при повторном `job.found`**
   - При каждом `job.found` сервис ищет все `NEW` вакансии и создаёт Application. Если одна вакансия не была переведена в `MATCHED` до следующего события — создастся дубль.
   - **Option A:** Атомарный `MATCHED`-статус сразу перед enqueue (выбрано в плане).
   - **Option B:** `findOrCreate` с проверкой на существующий Application по `jobId`.
   - **Рекомендация:** Option A достаточна для v1; при промышленном использовании нужна транзакция.

2. **Резюме по умолчанию**
   - `createFromJob` берёт `ResumesRepository.findLatest()`. Если резюме нет — `resumeId: null`. Граф адаптации должен это обрабатывать (уже обрабатывает через `application.resume?.content ?? ''`).

3. **HRContact при создании Application**
   - На момент создания Application HR-контакт может быть неизвестен. `hrContactId: null` допустимо (nullable в entity). Граф коммуникации получает его через `findWithRelations`.

4. **Частота `embedPending`**
   - В плане: каждые 15 минут. Если объём переписки большой — рассмотреть BullMQ очередь вместо Cron. Для v1 Cron достаточен.

---

## Risks & Mitigation

- **Риск: кольцевые зависимости** при добавлении импортов в `ApplicationsModule`.
  - **Митигация:** `CorrespondenceEmbedService` размещается в `AiModule` (уже импортирует ApplicationsModule). `ApplicationsModule` не импортирует `AiModule` или `CommunicationModule`.

- **Риск: `job.found` эмитируется с `{source, count}`, но не с `jobId`**. Сервис не знает, какие именно вакансии новые.
  - **Митигация:** `ApplicationsService.handleJobFound` запрашивает `JobsRepository.findByStatus(NEW)` из БД — все только что вставленные вакансии имеют статус `NEW` по умолчанию.

- **Риск: race condition** — два параллельных `job.found` обрабатывают одни и те же `NEW` вакансии.
  - **Митигация:** EventEmitter2 в NestJS однопоточный, race condition в рамках одного процесса невозможна. При горизонтальном масштабировании нужна транзакция с `SELECT ... FOR UPDATE` — вне скоупа v1.

---

## Success Criteria

- [ ] `job.found` → вакансии со статусом NEW → Applications созданы → `adapt-resume` добавлен в очередь
- [ ] `adapt-resume` → `generate-cover-letter` → `application.ready` → `send-message` добавлен в очередь
- [ ] `send-message` → CommunicationGraph генерирует черновик → TelegramBot уведомляет владельца
- [ ] `/approve <id>` в боте → CommunicationService отправляет сообщение HR → статус APPLIED
- [ ] `/reject <id>` → статус DRAFT
- [ ] HR отвечает → `check-inbox` → Correspondence сохранён → статус REPLIED
- [ ] Correspondence embed в Qdrant каждые 15 минут
- [ ] Все тесты проходят (`npx jest --runInBand`)
- [ ] `npx tsc -p tsconfig.json --noEmit` без ошибок

---

## Notes for Atlas

- **Порядок выполнения:** 6.1 → 6.2 → 6.3 → 6.4 → 6.5. Фазы 6.3 и 6.4 независимы, можно параллелизировать.
- **Не нарушать:** `synchronize: false` — никаких изменений Entity без миграции. В этой фазе изменений Entity нет.
- **Важно:** В `ApplicationsService` все `@OnEvent` обработчики должны иметь `try/catch` и **никогда не выбрасывать** — согласно NestJS Architecture Rules.
- **ResumesModule**: нужно добавить его импорт в `ApplicationsModule` для доступа к `ResumesRepository`.
- **check-inbox cron**: для добавления `@InjectQueue('communication')` в `ScraperSchedulerService` нужно зарегистрировать эту очередь в модуле, где находится `ScraperSchedulerService` (это `ScrapersModule`).
- После каждой фазы запускать: `npx jest <spec-file> --runInBand` для проверки.
