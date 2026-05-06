# Plan: Phase 5 — Communication Layer

**Created:** 2026-05-06
**Status:** Ready for Atlas Execution
**Depends on:** Phase 4 (AI Layer complete — CommunicationGraph с interrupt() уже реализован)

---

## Summary

Фаза реализует два Telegram-клиента: `GramjsService` (MTProto, личный аккаунт) для отправки сообщений HR-контактам и чтения входящих, и `TelegramBotService` (nestjs-telegraf, бот) для уведомлений пользователя и обработки команд `/approve` / `/reject`. `CommunicationService` оркестрирует оба клиента через `CommunicationGraph`. BullMQ-процессор `communication` обрабатывает задачи `send-message` и `check-inbox`.

**Критический момент:** `CommunicationGraph.resume()` уже реализован в `src/ai/langgraph/graphs/communication.graph.ts` через `graph.stream(new Command({ resume: approvedText }))`. Бот должен вызывать именно его, а не `@langchain/langgraph-sdk`.

---

## Context & Analysis

### Существующее в кодовой базе

**Уже готово:**
- `src/ai/langgraph/graphs/communication.graph.ts` — `start(applicationId)` и `resume(applicationId, approvedText)` реализованы
- `src/config/configuration.ts` — `telegramBotConfig`, `telegramMtprotoConfig` уже зарегистрированы
- `src/config/validation.schema.ts` — `TELEGRAM_BOT_TOKEN`, `TELEGRAM_API_ID`, `TELEGRAM_API_HASH`, `TELEGRAM_SESSION` уже валидируются
- `telegram` пакет (gramjs) — установлен, используется в `TelegramChannelScraper`
- `nestjs-telegraf`, `telegraf` — установлены
- `Application.messageDraft` — поле для хранения черновика сообщения
- `HRContact.telegramUsername` — поле для адреса HR в Telegram
- `Correspondence` entity с `direction` (IN/OUT) и `platform` (TELEGRAM)
- `CorrespondenceRepository` — `src/applications/correspondence.repository.ts` (нужно проверить наличие)
- `ApplicationsRepository.updateDraft()` — метод уже есть
- `QueueModule` с очередью `ai` — паттерн для очереди `communication` аналогичен

**Заглушки, требующие доработки:**
- `sendMessage` нода в `communication.graph.ts` — только обновляет `messageDraft` в БД, не отправляет реальное сообщение
- `AiProcessor` — нет обработки `send-message` и `check-inbox`
- `AppModule` — нет импортов `CommunicationModule` и `TelegramModule`

**Требует создания:**
- `src/communication/communication.module.ts`
- `src/communication/gramjs.service.ts`
- `src/communication/communication.service.ts`
- `src/telegram/telegram.module.ts`
- `src/telegram/telegram-bot.service.ts`
- `src/queue/processors/communication.processor.ts`
- `TELEGRAM_OWNER_CHAT_ID` в config и validation (для отправки уведомлений пользователю через бот)

### Ключевые зависимости

```
CommunicationProcessor (BullMQ)
  └─► send-message job
        └─► CommunicationService.sendMessage(applicationId)
              ├─► CommunicationGraph.start(applicationId)  — генерирует черновик + interrupt()
              └─► TelegramBotService.notifyDraft(applicationId, draft) — уведомляет пользователя

Пользователь → /approve <applicationId> [текст] → бот
  └─► CommunicationService.approveAndSend(applicationId, approvedText)
        ├─► CommunicationGraph.resume(applicationId, approvedText) — возобновляет граф
        └─► GramjsService.sendMessage(hrTelegramUsername, approvedText) — реальная отправка HR
              └─► CorrespondenceRepository.save({ direction: OUT, content, applicationId })

CommunicationProcessor
  └─► check-inbox job (каждые 30 мин)
        └─► CommunicationService.checkInbox()
              └─► GramjsService.getUnreadMessages(hrUsernames[])
                    └─► CorrespondenceRepository.save({ direction: IN, content, applicationId })
```

### Конфликт MTProto сессий

`TelegramChannelScraper` создаёт новый `TelegramClient` при каждом вызове `scrapeAll()` — это безопасно. `GramjsService` должен быть **постоянным синглтоном** с одним подключённым клиентом. Обе службы используют одни и те же `TELEGRAM_API_ID` / `TELEGRAM_API_HASH` / `TELEGRAM_SESSION`, но MTProto допускает несколько сессий с одними кредами при условии, что они не подключены одновременно. Для безопасности: `GramjsService.onModuleInit()` подключается; `TelegramChannelScraper` подключается и отключается на каждый запуск — гонки нет, так как это разные сценарии.

---

## Relevant Files

| Файл | Что изменяется |
|---|---|
| `src/ai/langgraph/graphs/communication.graph.ts` | Обновить `sendMessage` ноду: вызов `GramjsService` + `CorrespondenceRepository` |
| `src/communication/gramjs.service.ts` | **Создать** — MTProto синглтон |
| `src/communication/communication.service.ts` | **Создать** — оркестрация |
| `src/communication/communication.module.ts` | **Создать** |
| `src/telegram/telegram-bot.service.ts` | **Создать** — бот-уведомления + команды |
| `src/telegram/telegram.module.ts` | **Создать** |
| `src/queue/processors/communication.processor.ts` | **Создать** — BullMQ `communication` очередь |
| `src/queue/processors/scraper-scheduler.service.ts` | Добавить cron для `check-inbox` |
| `src/config/configuration.ts` | Добавить `telegramOwnerConfig` |
| `src/config/validation.schema.ts` | Добавить `TELEGRAM_OWNER_CHAT_ID` |
| `src/app.module.ts` | Импортировать `CommunicationModule`, `TelegramModule`, зарегистрировать `communication` очередь |

---

## Implementation Phases

### Phase 5.1: Config — добавить TELEGRAM_OWNER_CHAT_ID

**Objective:** Бот должен знать, кому отправлять уведомления.

**Files to Modify:**
- `src/config/configuration.ts` — добавить `telegramOwnerConfig`
- `src/config/validation.schema.ts` — добавить `TELEGRAM_OWNER_CHAT_ID: Joi.number().required()`

**Steps:**
1. Добавить в `configuration.ts`:
   ```typescript
   export const telegramOwnerConfig = registerAs('telegramOwner', () => ({
     chatId: parseInt(process.env.TELEGRAM_OWNER_CHAT_ID ?? '0', 10),
   }));
   ```
2. Зарегистрировать в `ConfigModule.forRoot({ load: [..., telegramOwnerConfig] })` в `app.module.ts`
3. Добавить в `validation.schema.ts`: `TELEGRAM_OWNER_CHAT_ID: Joi.number().required()`

**Acceptance Criteria:**
- [ ] Приложение падает при запуске без `TELEGRAM_OWNER_CHAT_ID`
- [ ] `telegramOwnerConfig` доступен через `@Inject`

---

### Phase 5.2: GramjsService — MTProto синглтон

**Objective:** Постоянно подключённый клиент gramjs для отправки и чтения сообщений HR.

**Files to Create:**
- `src/communication/gramjs.service.ts`
- `src/communication/communication.module.ts`

**Interface:**
```typescript
export interface GramjsService {
  sendMessage(hrUsername: string, text: string): Promise<void>;
  getUnreadFromUsers(usernames: string[]): Promise<Array<{ username: string; text: string; date: Date }>>;
}
```

**Key Implementation Rules:**
- Implements `OnModuleInit`, `OnModuleDestroy`
- `onModuleInit()` — подключиться к MTProto: `await this.client.connect()`
- `onModuleDestroy()` — `await this.client.disconnect()`
- `sendMessage` — использовать `client.sendMessage(hrUsername, { message: text })`
- Flood wait handling: перехватывать `FloodWaitError`, ждать `(err.seconds + 5) * 1000` мс, повторять до 3 раз
- **Никогда не логировать**: `session`, `apiId`, `apiHash`, содержимое сообщений (только метаданные)
- `@Inject(telegramMtprotoConfig.KEY)` для конфига

**Tests (`src/communication/gramjs.service.spec.ts`):**
- Мок `TelegramClient` — проверить, что `connect()` вызван в `onModuleInit()`
- Проверить, что `FloodWaitError` вызывает повторную попытку (не выброс немедленно)
- Проверить, что после 3 неудачных попыток выбрасывается ошибка

**Acceptance Criteria:**
- [ ] `onModuleInit` вызывает `client.connect()`
- [ ] `onModuleDestroy` вызывает `client.disconnect()`
- [ ] Flood wait корректно обрабатывается (ожидание + retry)
- [ ] Нет логирования секретов

---

### Phase 5.3: TelegramBotService — бот для пользователя

**Objective:** nestjs-telegraf бот принимает `/approve` / `/reject` от владельца, отправляет уведомления о черновиках.

**Files to Create:**
- `src/telegram/telegram-bot.service.ts`
- `src/telegram/telegram.module.ts`

**Key Implementation Rules:**
- `@Update()` + `@Injectable()` декораторы
- Защита команд: проверять `ctx.from?.id === this.ownerChatId` перед обработкой
- `/approve <applicationId> [текст сообщения]` — если текст не передан, использовать `messageDraft` из БД
- `/reject <applicationId>` — обновить статус Application на `DRAFT`, уведомить
- `/start` — описание команд
- `notifyDraft(applicationId, draft, companyName, roleName)` — публичный метод для вызова из `CommunicationService`; отправляет через `bot.telegram.sendMessage(ownerChatId, ...)`

**Безопасность:**
```typescript
private guardOwner(ctx: Context): boolean {
  if (ctx.from?.id !== this.ownerChatId) {
    void ctx.reply('Unauthorized');
    return false;
  }
  return true;
}
```

**TelegramModule:**
```typescript
TelegrafModule.forRootAsync({
  inject: [ConfigService],
  useFactory: (cfg: ConfigService) => ({
    token: cfg.get<string>('telegramBot.token')!,
  }),
})
```

**Tests (`src/telegram/telegram-bot.service.spec.ts`):**
- Мок `ctx.from.id` !== ownerChatId → команда отклоняется
- `/approve <id>` с текстом → вызывается `CommunicationService.approveAndSend(id, text)`
- `/approve <id>` без текста → вызывается `CommunicationService.approveAndSend(id, draft)` где draft из БД
- `/reject <id>` → вызывается `CommunicationService.reject(id)`

**Acceptance Criteria:**
- [ ] Неавторизованные пользователи получают `Unauthorized`
- [ ] `/approve` с текстом и без текста работают корректно
- [ ] `notifyDraft()` отправляет сообщение с кнопками или форматированным текстом

---

### Phase 5.4: CommunicationService — оркестрация

**Objective:** Единая точка входа, связывающая граф, gramjs и бот.

**Files to Create:**
- `src/communication/communication.service.ts`

**Methods:**
```typescript
// Запускает граф → получает черновик → уведомляет пользователя через бот
async initiateCommunication(applicationId: string): Promise<void>

// Вызывается ботом при /approve: resume граф → отправить реальное сообщение HR → сохранить Correspondence
async approveAndSend(applicationId: string, approvedText: string): Promise<void>

// Вызывается ботом при /reject: обновить статус
async reject(applicationId: string): Promise<void>

// Вызывается из check-inbox: прочитать входящие от HR → сохранить Correspondence
async checkInbox(): Promise<void>
```

**`approveAndSend` logic:**
1. Получить Application с hrContact (нужен `telegramUsername`)
2. Вызвать `CommunicationGraph.resume(applicationId, approvedText)`
3. Вызвать `GramjsService.sendMessage(hrContact.telegramUsername, approvedText)`
4. Сохранить `Correspondence { direction: OUT, content: approvedText, platform: TELEGRAM }`
5. Обновить `Application.status` → `APPLIED`

**ВАЖНО:** `CommunicationGraph.resume()` возобновляет граф, который затем выполняет ноду `sendMessage`. Сейчас `sendMessage` нода — заглушка. В Phase 5.6 она будет обновлена. До тех пор `CommunicationService.approveAndSend()` должен сам сохранять Correspondence и отправлять через gramjs.

**Tests (`src/communication/communication.service.spec.ts`):**
- `initiateCommunication` → вызывает `CommunicationGraph.start` → передаёт draft в `TelegramBotService.notifyDraft`
- `approveAndSend` → вызывает `GramjsService.sendMessage` и сохраняет Correspondence
- `checkInbox` → сохраняет входящие сообщения с `direction: IN`

**Acceptance Criteria:**
- [ ] `initiateCommunication` не выбрасывает при ошибке графа (граф сам обрабатывает ошибки)
- [ ] `approveAndSend` сохраняет Correspondence в БД
- [ ] `checkInbox` создаёт записи Correspondence с `direction: IN`

---

### Phase 5.5: CommunicationProcessor — BullMQ

**Objective:** Обработчик очереди `communication` для задач `send-message` и `check-inbox`.

**Files to Create:**
- `src/queue/processors/communication.processor.ts`

**Files to Modify:**
- `src/queue/processors/scraper-scheduler.service.ts` — добавить cron для `check-inbox`
- `src/app.module.ts` — зарегистрировать `BullModule.registerQueue({ name: 'communication' })`

**Processor:**
```typescript
@Processor('communication')
export class CommunicationProcessor extends WorkerHost {
  async process(job: Job): Promise<void> {
    switch (job.name) {
      case 'send-message':
        await this.communicationService.initiateCommunication(job.data.applicationId);
        break;
      case 'check-inbox':
        await this.communicationService.checkInbox();
        break;
    }
  }
}
```

**Cron в ScraperSchedulerService:**
```typescript
@Cron(CronExpression.EVERY_30_MINUTES)
async scheduleCheckInbox(): Promise<void> {
  await this.communicationQueue.add('check-inbox', {});
}
```

**Связь с AiProcessor:** После генерации cover letter `AiProcessor` эмитит `application.ready`. Нужно добавить обработчик, который добавляет задачу `send-message` в очередь `communication`.

**Tests (`src/queue/processors/communication.processor.spec.ts`):**
- `send-message` → вызывает `CommunicationService.initiateCommunication`
- `check-inbox` → вызывает `CommunicationService.checkInbox`
- Неизвестный job name → логирует warn, не выбрасывает

**Acceptance Criteria:**
- [ ] `check-inbox` добавляется в очередь каждые 30 минут
- [ ] `send-message` запускается из AiProcessor после generate-cover-letter
- [ ] Провалившийся job логируется с `@OnWorkerEvent('failed')`

---

### Phase 5.6: Обновить sendMessage ноду в CommunicationGraph

**Objective:** Нода `sendMessage` должна реально отправлять сообщение HR через `GramjsService`.

**Files to Modify:**
- `src/ai/langgraph/graphs/communication.graph.ts`
- `src/ai/ai.module.ts` — добавить `GramjsService` и `CorrespondenceRepository` в providers (или импортировать `CommunicationModule`)

**Проблема архитектуры:** Граф живёт в `AiModule`, `GramjsService` — в `CommunicationModule`. Нарушение принципа разделения слоёв. 

**Решение:** `CommunicationService.approveAndSend()` вызывает `GramjsService` сам, а нода `sendMessage` в графе только логирует и обновляет статус. Граф не должен знать о транспортном слое.

**Изменение ноды `sendMessage`:**
```typescript
.addNode('sendMessage', async (state) => {
  // GramjsService вызывается из CommunicationService.approveAndSend,
  // который resume-ит этот граф с approvedText.
  // Нода только фиксирует финальное состояние.
  if (state.error) return { error: state.error };

  await this.applicationsRepository.updateStatus(
    state.applicationId,
    ApplicationStatus.APPLIED,
  );
  return {};
})
```

**Acceptance Criteria:**
- [ ] `sendMessage` нода обновляет статус Application на `APPLIED`
- [ ] Граф не импортирует ничего из `CommunicationModule`

---

### Phase 5.7: Wiring — AppModule + QueueModule

**Objective:** Зарегистрировать все новые модули и очереди.

**Files to Modify:**
- `src/app.module.ts`

**Changes:**
```typescript
import { CommunicationModule } from './communication/communication.module';
import { TelegramModule } from './telegram/telegram.module';

// В BullModule.registerQueue добавить:
BullModule.registerQueue(
  { name: 'scraper' },
  { name: 'ai' },
  { name: 'communication' }, // новое
)

// В imports:
CommunicationModule,
TelegramModule,
```

**Acceptance Criteria:**
- [ ] Приложение стартует без ошибок DI
- [ ] `communication` очередь видна в Bull Dashboard

---

## Open Questions

1. **Входящие от HR: как определить applicationId?**
   - **Option A:** Хранить маппинг `hrTelegramUsername → applicationId` в Redis при отправке
   - **Option B:** Искать в БД `HRContact.telegramUsername` → `HRContact.jobId` → последний `Application`
   - **Recommendation:** Option B — избегает дополнительной зависимости, достаточно для v1

2. **MTProto конфликт сессий со скрапером:**
   - **Option A:** Один `GramjsService` с постоянным подключением, `TelegramChannelScraper` использует его через DI
   - **Option B:** Два раздельных клиента с одной сессией (gramjs допускает несколько подключений)
   - **Recommendation:** Option A — рефакторинг `TelegramChannelScraper` чтобы использовать инжектированный `GramjsService`. Это Phase 5.8 (опциональная).

3. **Формат уведомления бота пользователю:**
   - **Option A:** Простой текст с inline-кнопками (Approve / Reject)
   - **Option B:** Текстовые команды `/approve <id>`
   - **Recommendation:** Option A — лучший UX; но требует обработки `callbackQuery`. Option B — проще реализовать. Для v1 — Option B.

---

## Risks & Mitigation

- **Risk:** Flood wait от Telegram при check-inbox с большим количеством HR
  - **Mitigation:** Batch не более 10 запросов за один запуск, пауза 2 сек между запросами

- **Risk:** gramjs сессия истекает или разлогинивается
  - **Mitigation:** `OnWorkerEvent('failed')` логирует ошибку; при ошибке аутентификации — алерт пользователю через бота

- **Risk:** `CommunicationGraph.resume()` вызывается для несуществующего thread_id
  - **Mitigation:** Граф уже имеет `handleError` ноду; добавить проверку в `CommunicationService`

- **Risk:** Циклическая зависимость: `TelegramModule` → `CommunicationModule` → `TelegramModule`
  - **Mitigation:** `TelegramBotService` инжектирует `CommunicationService`; `CommunicationService` инжектирует `TelegramBotService` через `forwardRef()` или через EventEmitter2

---

## Success Criteria

- [ ] `GramjsService` подключается при старте, отключается при остановке
- [ ] Бот отвечает на `/approve` и `/reject` только от владельца (TELEGRAM_OWNER_CHAT_ID)
- [ ] После `/approve` — сообщение реально отправляется HR через MTProto
- [ ] После отправки — `Correspondence { direction: OUT }` появляется в БД
- [ ] `check-inbox` каждые 30 мин сохраняет входящие как `Correspondence { direction: IN }`
- [ ] Все тесты проходят: `npm run test`
- [ ] Нет секретов в логах

---

## Notes for Atlas

- Не использовать `@langchain/langgraph-sdk` — граф встроен в NestJS, `CommunicationGraph.resume()` уже реализован
- Порядок выполнения фаз: 5.1 → 5.2 → 5.3 → 5.4 → 5.5 → 5.6 → 5.7
- Phase 5.8 (рефакторинг TelegramChannelScraper под GramjsService) — опциональна для v1
- LangGraph ноды **никогда не выбрасывают** — ошибки возвращаются как `{ error: '...' }`
- `GramjsService` — `@Injectable({ scope: Scope.DEFAULT })` (синглтон)
- Проверить, существует ли `src/applications/correspondence.repository.ts` перед созданием
- `TELEGRAM_OWNER_CHAT_ID` — числовой Telegram user ID владельца, получить через `@userinfobot`
