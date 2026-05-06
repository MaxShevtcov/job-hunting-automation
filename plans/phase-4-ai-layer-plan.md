# Plan: Phase 4 — AI Layer

**Created:** 2026-05-06
**Status:** Ready for Atlas Execution
**Depends on:** Phase 2 (Data Layer) ✅ Complete, Phase 3 (Scrapers) ✅ Complete

## Summary

Реализует полный AI-стек поверх уже готовой инфраструктуры: **OpenAIService** (обёртка ChatOpenAI + Embeddings) → **RagService** (высокоуровневый RAG через LangChain + Qdrant) → три LangGraph-графа (`ResumeAdaptationGraph`, `CoverLetterGraph`, `CommunicationGraph` с human-in-loop interrupt) → **AiProcessor** (BullMQ-обработчик очереди `ai`). `QdrantService` и конфиги уже существуют, нужно надстроить над ними LangChain-слой и графы.

---

## Context & Analysis

### Что уже есть

| Файл / компонент | Статус | Примечание |
|---|---|---|
| `src/ai/rag/qdrant.service.ts` | ✅ готов | Низкоуровневый клиент: `upsert`, `search`, `delete` |
| `src/ai/rag/qdrant.constants.ts` | ✅ готов | `QDRANT_COLLECTIONS`, `EMBEDDING_DIMENSIONS = 1536` |
| `src/ai/rag/qdrant.module.ts` | ✅ готов | Экспортирует `QdrantService` |
| `src/config/configuration.ts` | ✅ готов | `openaiConfig`, `qdrantConfig`, `databaseConfig` |
| `src/config/validation.schema.ts` | ✅ готов | `OPENAI_API_KEY`, `OPENAI_MODEL` |
| `src/jobs/jobs.repository.ts` | ✅ готов | `findById`, `upsert` |
| `src/resumes/resumes.repository.ts` | ✅ готов | `findBase`, `save` |
| `src/applications/applications.repository.ts` | ✅ готов | `findById`, `save` |
| `src/scrapers/telegram/telegram-channel.scraper.ts` | ✅ готов | `parseJobPost` — эвристика-заглушка, **заменить на LLM в 4.1** |

### Что нужно создать

```
src/ai/
  ai.module.ts                          ← главный AiModule (PostgresSaver + все провайдеры)
  llm/
    openai.service.ts                   ← ChatOpenAI + OpenAIEmbeddings обёртки
  rag/
    rag.service.ts                      ← высокоуровневый RAG (embed+upsert, search)
  langgraph/
    checkpointer.provider.ts            ← DI-провайдер для PostgresSaver
    graphs/
      resume-adaptation.graph.ts        ← ResumeAdaptationGraph
      cover-letter.graph.ts             ← CoverLetterGraph
      communication.graph.ts            ← CommunicationGraph (interrupt)
queue/
  processors/
    ai.processor.ts                     ← BullMQ @Processor('ai')
```

### Пакеты — нужно установить

```bash
npm install @langchain/langgraph-checkpoint-postgres
```

> `@langchain/community` (уже установлен) содержит `QdrantVectorStore` по пути
> `@langchain/community/vectorstores/qdrant` — отдельного пакета не требуется.

### Ключевые зависимости между компонентами

```
openaiConfig
  └─► OpenAIService (ChatOpenAI + Embeddings)
        └─► RagService (embed/search через QdrantVectorStore)
              └─► используется в нодах CoverLetterGraph и CommunicationGraph

PostgresSaver (checkpointer)
  └─► compile({ checkpointer }) для всех трёх графов

ResumeAdaptationGraph ← ApplicationsRepository, ResumesRepository
CoverLetterGraph      ← RagService, ApplicationsRepository
CommunicationGraph    ← RagService, ApplicationsRepository, interrupt()
                           └─► Phase 5 (GramjsService) финально закрывает sendMessage

AiProcessor (BullMQ)
  └─► ResumeAdaptationGraph.run(applicationId)
  └─► CoverLetterGraph.run(applicationId)
  └─► слушает EventEmitter2 'job.found'
```

---

## Implementation Phases

### Phase 4.0: Установка зависимостей + CHECKPOINTER_TOKEN

**Objective:** Установить `@langchain/langgraph-checkpoint-postgres`, создать DI-провайдер для `PostgresSaver`, пробросить в `AiModule`.

**Установка:**
```bash
npm install @langchain/langgraph-checkpoint-postgres
```

**Files to Create:**
- `src/ai/langgraph/checkpointer.provider.ts`
- `src/ai/ai.module.ts` (скелет — расширяется в следующих фазах)

**`checkpointer.provider.ts`:**
```typescript
import { Provider, Inject } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { PostgresSaver } from '@langchain/langgraph-checkpoint-postgres';
import { databaseConfig } from '../../config/configuration';

export const CHECKPOINTER_TOKEN = Symbol('CHECKPOINTER_TOKEN');

export const checkpointerProvider: Provider = {
  provide: CHECKPOINTER_TOKEN,
  inject: [databaseConfig.KEY],
  useFactory: async (config: ConfigType<typeof databaseConfig>) => {
    const connString = `postgresql://${config.username}:${config.password}@${config.host}:${config.port}/${config.name}`;
    const saver = PostgresSaver.fromConnString(connString);
    await saver.setup(); // создаёт таблицы checkpoints — идемпотентно
    return saver;
  },
};
```

**`ai.module.ts` (скелет):**
```typescript
@Module({
  imports: [
    QdrantModule,
    JobsModule,
    ResumesModule,
    ApplicationsModule,
    BullModule.registerQueue({ name: 'ai' }),
  ],
  providers: [
    checkpointerProvider,
    // добавляется в последующих фазах
  ],
  exports: [CHECKPOINTER_TOKEN],
})
export class AiModule {}
```

**Добавить `AiModule` в `AppModule`:**
```typescript
// src/app.module.ts
import { AiModule } from './ai/ai.module';
// ...
imports: [..., AiModule],
```

**Acceptance Criteria:**
- [ ] `npm run build` — 0 ошибок
- [ ] `PostgresSaver.setup()` не бросает при запуске (таблицы checkpoint создаются)
- [ ] `CHECKPOINTER_TOKEN` инжектируется через конструктор

---

### Phase 4.1: OpenAIService

**Objective:** Обёртка над `ChatOpenAI` (генерация текста) и `OpenAIEmbeddings` (векторизация). Единственный провайдер LLM в приложении — все графы и RagService используют только его.

**Files to Create:**
- `src/ai/llm/openai.service.ts`

**Ключевая реализация:**
```typescript
// src/ai/llm/openai.service.ts
@Injectable()
export class OpenAIService {
  private readonly logger = new Logger(OpenAIService.name);
  readonly chat: ChatOpenAI;
  readonly embeddings: OpenAIEmbeddings;

  constructor(
    @Inject(openaiConfig.KEY)
    private readonly config: ConfigType<typeof openaiConfig>,
  ) {
    this.chat = new ChatOpenAI({
      apiKey: this.config.apiKey,
      model: this.config.model,
      temperature: 0.2,
    });
    this.embeddings = new OpenAIEmbeddings({
      apiKey: this.config.apiKey,
      model: 'text-embedding-3-small',
    });
  }

  // Удобный метод для одиночного вызова с system+user промптами
  async generate(systemPrompt: string, userContent: string): Promise<string> {
    const messages = [
      new SystemMessage(systemPrompt),
      new HumanMessage(userContent),
    ];
    const response = await this.chat.invoke(messages);
    return response.content as string;
  }

  async embed(text: string): Promise<number[]> {
    return this.embeddings.embedQuery(text);
  }
}
```

**Бонус — заменить эвристику в TelegramChannelScraper:**
После создания `OpenAIService` заменить `parseJobPost()` в `src/scrapers/telegram/telegram-channel.scraper.ts` на LLM-парсинг со structured output:
```typescript
// Structured output через .withStructuredOutput
const parser = this.openaiService.chat.withStructuredOutput(channelJobSchema);
const parsed = await parser.invoke([new HumanMessage(text)]);
```

**Добавить в `AiModule.providers`:** `OpenAIService`

**Acceptance Criteria:**
- [ ] `OpenAIService` инжектируется в тестовый модуль без ошибок
- [ ] `generate()` возвращает строку (юнит-тест с моком `ChatOpenAI`)
- [ ] `embed()` возвращает массив длиной 1536 (юнит-тест с моком)
- [ ] `apiKey` не попадает в логи

---

### Phase 4.2: RagService

**Objective:** Высокоуровневый RAG-сервис: чанкинг документов, запись в Qdrant через `QdrantVectorStore`, поиск по сходству. Используется в нодах графов вместо прямого `QdrantService`.

**Files to Create:**
- `src/ai/rag/rag.service.ts`

**Ключевая реализация:**
```typescript
// src/ai/rag/rag.service.ts
@Injectable()
export class RagService {
  private readonly logger = new Logger(RagService.name);
  private readonly splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 500,
    chunkOverlap: 50,
  });

  constructor(
    private readonly openaiService: OpenAIService,
    @Inject(qdrantConfig.KEY)
    private readonly config: ConfigType<typeof qdrantConfig>,
  ) {}

  private getVectorStore(collection: QdrantCollection): QdrantVectorStore {
    return new QdrantVectorStore(this.openaiService.embeddings, {
      url: this.config.url,
      apiKey: this.config.apiKey || undefined,
      collectionName: collection,
    });
  }

  async embedAndUpsert(
    collection: QdrantCollection,
    id: string,
    text: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    const chunks = await this.splitter.createDocuments(
      [text],
      [{ sourceId: id, ...metadata }],
    );
    const store = this.getVectorStore(collection);
    // id-ы формируем как `${id}-chunk-${index}` для идемпотентности
    const ids = chunks.map((_, i) => `${id}-chunk-${i}`);
    await store.addDocuments(chunks, { ids });
  }

  async similaritySearch(
    collection: QdrantCollection,
    query: string,
    k = 5,
  ): Promise<string[]> {
    try {
      const store = this.getVectorStore(collection);
      const docs = await store.similaritySearch(query, k);
      return docs.map((d) => d.pageContent);
    } catch (err) {
      this.logger.warn(`RAG search failed in ${collection}: ${String(err)}`);
      return [];
    }
  }
}
```

**Добавить в `AiModule.providers`:** `RagService`

**Acceptance Criteria:**
- [ ] `embedAndUpsert()` chunked документ с правильными метаданными (юнит-тест с моком `QdrantVectorStore`)
- [ ] `similaritySearch()` возвращает `[]` при ошибке Qdrant (не бросает)
- [ ] Коллекция передаётся только через `QDRANT_COLLECTIONS` константу

---

### Phase 4.3: ResumeAdaptationGraph

**Objective:** LangGraph граф адаптации резюме под конкретную вакансию.

**Files to Create:**
- `src/ai/langgraph/graphs/resume-adaptation.graph.ts`

**State:**
```typescript
const ResumeAdaptationState = Annotation.Root({
  applicationId: Annotation<string>(),
  jobDescription:  Annotation<string>(),
  requirements:    Annotation<string>(),
  baseResumeContent: Annotation<string>(),
  skillsAnalysis:  Annotation<string>(),
  retrievedContext: Annotation<string[]>({ reducer: (a, b) => [...a, ...b] }),
  adaptedResumeContent: Annotation<string>(),
  error: Annotation<string | null>(),
});
```

**Ноды:**
| Нода | Ответственность |
|---|---|
| `loadData` | Загружает Job + базовое резюме из БД через репозитории |
| `analyzeJob` | GPT извлекает ключевые навыки и требования из описания вакансии |
| `retrieveContext` | RAG: поиск похожих чанков резюме в коллекции `resumes` |
| `adaptSections` | GPT переписывает секции резюме с учётом требований + retrieved context |
| `finalize` | Сохраняет адаптированное резюме в `resumes` таблицу, обновляет `applications.resumeId` |
| `handleError` | Логирует ошибку, обновляет `applications.status = DRAFT` |

**Граф:**
```
__start__
  └─► loadData
        └─► analyzeJob
              └─► retrieveContext
                    └─► adaptSections
                          └─► finalize
                                └─► __end__
(при state.error на любом шаге → handleError → __end__)
```

**Публичный метод:**
```typescript
@Injectable()
export class ResumeAdaptationGraph {
  constructor(
    @Inject(CHECKPOINTER_TOKEN) private readonly checkpointer: PostgresSaver,
    private readonly openaiService: OpenAIService,
    private readonly ragService: RagService,
    private readonly jobsRepository: JobsRepository,
    private readonly resumesRepository: ResumesRepository,
    private readonly applicationsRepository: ApplicationsRepository,
  ) {}

  async run(applicationId: string): Promise<void> {
    const graph = this.buildGraph();
    await graph.invoke(
      { applicationId, error: null, retrievedContext: [] },
      { configurable: { thread_id: applicationId } },
    );
  }

  private buildGraph() {
    return new StateGraph(ResumeAdaptationState)
      .addNode('loadData', (s) => this.loadDataNode(s))
      .addNode('analyzeJob', (s) => this.analyzeJobNode(s))
      .addNode('retrieveContext', (s) => this.retrieveContextNode(s))
      .addNode('adaptSections', (s) => this.adaptSectionsNode(s))
      .addNode('finalize', (s) => this.finalizeNode(s))
      .addNode('handleError', (s) => this.handleErrorNode(s))
      .addEdge('__start__', 'loadData')
      .addConditionalEdges('loadData', (s) => s.error ? 'handleError' : 'analyzeJob')
      .addConditionalEdges('analyzeJob', (s) => s.error ? 'handleError' : 'retrieveContext')
      .addConditionalEdges('retrieveContext', (s) => s.error ? 'handleError' : 'adaptSections')
      .addConditionalEdges('adaptSections', (s) => s.error ? 'handleError' : 'finalize')
      .addEdge('finalize', '__end__')
      .addEdge('handleError', '__end__')
      .compile({ checkpointer: this.checkpointer });
  }
}
```

**Промпты (в отдельных константах):**
```typescript
// src/ai/langgraph/graphs/resume-adaptation.graph.ts (в начале файла)
const ANALYZE_JOB_SYSTEM = `Ты — HR-эксперт. Из описания вакансии извлеки:
- Список ключевых технических навыков (топ-10)
- Опыт (лет, технологии)
- Тип позиции (senior/middle/junior)
Ответ в формате JSON.`;

const ADAPT_RESUME_SYSTEM = `Ты — карьерный коуч. Адаптируй резюме под требования вакансии.
Сохраняй только правдивые факты. Усиливай релевантный опыт. Не выдумывай.
Верни полный текст адаптированного резюме в Markdown.`;
```

**Acceptance Criteria:**
- [ ] Граф выполняется без throw при любой ошибке LLM (возвращает `{ error: ... }`)
- [ ] Checkpoint сохраняется в PostgreSQL после каждой ноды
- [ ] Повторный вызов с тем же `applicationId` не создаёт дубликат резюме (idempotent через `resumeId`)
- [ ] `adaptedResumeContent` записывается в новую строку `resumes` с `isBase = false`

---

### Phase 4.4: CoverLetterGraph

**Objective:** LangGraph граф генерации сопроводительного письма с RAG-контекстом из прошлой переписки и резюме.

**Files to Create:**
- `src/ai/langgraph/graphs/cover-letter.graph.ts`

**State:**
```typescript
const CoverLetterState = Annotation.Root({
  applicationId: Annotation<string>(),
  jobDescription:  Annotation<string>(),
  companyName:     Annotation<string>(),
  roleName:        Annotation<string>(),
  resumeContent:   Annotation<string>(),
  retrievedContext: Annotation<string[]>({ reducer: (a, b) => [...a, ...b] }),
  coverLetterDraft: Annotation<string>(),
  coverLetter:     Annotation<string>(),
  error: Annotation<string | null>(),
});
```

**Ноды:**
| Нода | Ответственность |
|---|---|
| `loadData` | Загружает Application + Job + адаптированное резюме |
| `analyzeJob` | GPT извлекает company, role, уникальные selling points компании |
| `retrieveContext` | RAG: `correspondence` (прошлые письма) + `resumes` (лучшие секции) |
| `draft` | GPT генерирует первый черновик письма |
| `refine` | GPT улучшает черновик: tone, specificity, call-to-action |
| `finalize` | Сохраняет `coverLetter` в `applications.coverLetter` |

**Граф:**
```
__start__ → loadData → analyzeJob → retrieveContext → draft → refine → finalize → __end__
(при error → handleError → __end__)
```

**Публичный метод:**
```typescript
async run(applicationId: string): Promise<void> {
  const graph = this.buildGraph();
  await graph.invoke(
    { applicationId, error: null, retrievedContext: [] },
    { configurable: { thread_id: `cover-${applicationId}` } },
  );
}
```

> `thread_id` = `cover-${applicationId}` — отличается от ResumeAdaptationGraph,
> чтобы checkpoint не конфликтовал.

**Acceptance Criteria:**
- [ ] `coverLetter` не пустая строка при успешном выполнении
- [ ] RAG-поиск из двух коллекций (`correspondence`, `resumes`) не блокирует пайплайн при пустой коллекции
- [ ] `applications.coverLetter` обновляется в БД

---

### Phase 4.5: CommunicationGraph (human-in-loop)

**Objective:** LangGraph граф генерации сообщения для HR с обязательным одобрением пользователя через `interrupt()`. Sendout реализуется заглушкой — финально закрывается в Phase 5.

**Files to Create:**
- `src/ai/langgraph/graphs/communication.graph.ts`

**State:**
```typescript
const CommunicationState = Annotation.Root({
  applicationId:   Annotation<string>(),
  hrContactName:   Annotation<string>(),
  hrTelegramUser:  Annotation<string>(),
  jobTitle:        Annotation<string>(),
  companyName:     Annotation<string>(),
  conversationHistory: Annotation<string[]>({ reducer: (a, b) => [...a, ...b] }),
  retrievedContext: Annotation<string[]>({ reducer: (a, b) => [...a, ...b] }),
  messageDraft:    Annotation<string>(),
  finalMessage:    Annotation<string>(),
  editRequested:   Annotation<boolean>(),
  error: Annotation<string | null>(),
});
```

**Ноды:**
| Нода | Ответственность |
|---|---|
| `loadContext` | Загружает Application, Job, HRContact, Correspondence из БД |
| `retrieveCorrespondence` | RAG: похожие переписки из коллекции `correspondence` |
| `generateMessage` | GPT генерирует черновик + **`interrupt({ draft })`** |
| `applyEdit` | (опционально) GPT применяет правки пользователя, затем снова interrupt |
| `sendMessage` | Заглушка — логирует финальное сообщение (Phase 5 заменяет на gramjs) |

**interrupt flow:**
```typescript
async function generateMessageNode(state): Promise<Partial<...>> {
  try {
    const draft = await llm.invoke([...]);
    // Пауза — пользователь увидит draft в Telegram-боте
    const approved: string = interrupt({ draft: draft.content as string });
    return { finalMessage: approved };
  } catch (err) {
    return { error: (err as Error).message };
  }
}
```

**Публичный API:**
```typescript
// Первый вызов — запускает граф до interrupt
async start(applicationId: string): Promise<{ draft: string }> {
  const graph = this.buildGraph();
  const stream = await graph.stream(
    { applicationId, error: null, retrievedContext: [], conversationHistory: [], editRequested: false },
    { configurable: { thread_id: applicationId } },
  );
  for await (const _ of stream) {} // drain
  
  // Читаем состояние после паузы
  const snapshot = await graph.getState({ configurable: { thread_id: applicationId } });
  const interruptValue = snapshot.tasks[0]?.interrupts[0]?.value as { draft: string };
  return { draft: interruptValue?.draft ?? '' };
}

// Вызывается после одобрения пользователем
async resume(applicationId: string, approvedText: string): Promise<void> {
  const graph = this.buildGraph();
  await graph.invoke(
    new Command({ resume: approvedText }),
    { configurable: { thread_id: applicationId } },
  );
}
```

**Acceptance Criteria:**
- [ ] `start()` возвращает `{ draft }` и не доходит до `sendMessage` без одобрения
- [ ] `resume()` продолжает с сохранённого checkpoint, `sendMessage` логирует `finalMessage`
- [ ] `editRequested = true` → `applyEdit` нода вызывается повторно перед interrupt
- [ ] `applicationId` ↔ `thread_id` маппинг сохраняется для Telegram-бота (Phase 5)

---

### Phase 4.6: AiProcessor (BullMQ)

**Objective:** BullMQ-процессор очереди `ai` — обрабатывает задачи `adapt-resume` и `generate-cover-letter`. Подписывается на EventEmitter2 `job.found` для автоматического старта пайплайна.

**Files to Create:**
- `src/queue/processors/ai.processor.ts`

**Ключевая реализация:**
```typescript
// src/queue/processors/ai.processor.ts
@Injectable()
@Processor('ai')
export class AiProcessor extends WorkerHost {
  private readonly logger = new Logger(AiProcessor.name);

  constructor(
    private readonly resumeAdaptationGraph: ResumeAdaptationGraph,
    private readonly coverLetterGraph: CoverLetterGraph,
    @InjectQueue('ai') private readonly aiQueue: Queue,
    private readonly eventEmitter: EventEmitter2,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    const { applicationId } = job.data as { applicationId: string };

    try {
      await job.updateProgress(0);

      switch (job.name) {
        case 'adapt-resume':
          await this.resumeAdaptationGraph.run(applicationId);
          await job.updateProgress(50);
          // После адаптации резюме — добавляем generate-cover-letter
          await this.aiQueue.add('generate-cover-letter', { applicationId }, {
            attempts: 3,
            backoff: { type: 'exponential', delay: 2000 },
          });
          break;

        case 'generate-cover-letter':
          await this.coverLetterGraph.run(applicationId);
          // Эмитим событие для Phase 6 (CommunicationGraph)
          this.eventEmitter.emit('application.ready', { applicationId });
          break;

        default:
          this.logger.warn(`Unknown AI job: ${job.name}`);
      }

      await job.updateProgress(100);
    } catch (err) {
      this.logger.error({ err, jobId: job.id, jobName: job.name }, 'AI processor failed');
      throw err; // BullMQ retry
    }
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job, err: Error): void {
    this.logger.error({ jobId: job.id, err }, 'AI job permanently failed');
  }
}
```

**EventEmitter2 listener (в AiModule или отдельном сервисе):**
```typescript
// При 'job.found' → создаём Application + добавляем в очередь adapt-resume
@OnEvent('job.found')
async onJobFound(event: { source: string; count: number }): Promise<void> {
  // Phase 6 Application lifecycle создаёт запись Application
  // Здесь: добавляем в очередь для AI-обработки новых вакансий
}
```

> **Примечание:** Полная цепочка `job.found → Application → adapt-resume` финализируется в Phase 6. В Phase 4 достаточно, что `AiProcessor` обрабатывает `adapt-resume` при явном добавлении задачи.

**Добавить в `AiModule`:**
- `AiProcessor` в providers
- `BullModule.registerQueue({ name: 'ai' })` в imports

**Acceptance Criteria:**
- [ ] `adapt-resume` → `ResumeAdaptationGraph.run()` → `generate-cover-letter` добавлен в очередь
- [ ] `generate-cover-letter` → `CoverLetterGraph.run()` → `application.ready` event
- [ ] BullMQ retry при ошибке LLM (attempts: 3, exponential backoff)
- [ ] `@OnWorkerEvent('failed')` логирует финальный провал

---

### Phase 4.7: Финальная сборка AiModule

**Objective:** Собрать всё в `AiModule`, подключить к `AppModule`, добавить `SCRAPER_KEYWORDS` в env.

**`src/ai/ai.module.ts` (финальный):**
```typescript
@Module({
  imports: [
    QdrantModule,
    JobsModule,
    ResumesModule,
    ApplicationsModule,
    BullModule.registerQueue({ name: 'ai' }),
  ],
  providers: [
    checkpointerProvider,
    OpenAIService,
    RagService,
    ResumeAdaptationGraph,
    CoverLetterGraph,
    CommunicationGraph,
    AiProcessor,
  ],
  exports: [
    CHECKPOINTER_TOKEN,
    OpenAIService,
    RagService,
    ResumeAdaptationGraph,
    CoverLetterGraph,
    CommunicationGraph,
  ],
})
export class AiModule implements OnModuleDestroy {
  constructor(@Inject(CHECKPOINTER_TOKEN) private readonly checkpointer: PostgresSaver) {}

  async onModuleDestroy(): Promise<void> {
    await this.checkpointer.end(); // закрывает pg pool
  }
}
```

**Добавить `AiModule` в `AppModule.imports`.**

**Acceptance Criteria:**
- [ ] `npm run build` — 0 ошибок TypeScript
- [ ] `npm run start:dev` — PostgresSaver.setup() выполняется без ошибок при старте
- [ ] Все графы инжектируются через DI (нет прямых `new`)
- [ ] `checkpointer.end()` вызывается при shutdown

---

## Тесты

### 4.1 OpenAIService unit tests

**`src/ai/llm/openai.service.spec.ts`:**
```typescript
// Мокаем ChatOpenAI.invoke и embedQuery
// Проверяем: generate() возвращает string, embed() возвращает number[1536]
// Проверяем: apiKey НЕ попадает в логи (spy на Logger)
```

### 4.2 RagService unit tests

**`src/ai/rag/rag.service.spec.ts`:**
```typescript
// Мокаем QdrantVectorStore.addDocuments и similaritySearch
// Проверяем: similaritySearch() возвращает [] при ошибке (не throw)
// Проверяем: embedAndUpsert() chunked на 500 символов
```

### 4.3 ResumeAdaptationGraph unit tests

**`src/ai/langgraph/graphs/resume-adaptation.graph.spec.ts`:**
```typescript
// Мокаем OpenAIService.generate() → фиксированный JSON
// Проверяем: при error в loadData → handleError нода, status = DRAFT
// Проверяем: при успехе → новая запись в resumes
```

### 4.4 AiProcessor unit tests

**`src/queue/processors/ai.processor.spec.ts`:**
```typescript
// Мокаем ResumeAdaptationGraph.run и CoverLetterGraph.run
// Проверяем: 'adapt-resume' → run() + добавление 'generate-cover-letter' в очередь
// Проверяем: unknown job name → warn лог
```

---

## Open Questions

1. **PostgresSaver vs InMemorySaver в тестах?**
   - **Option A:** `InMemorySaver` для всех unit-тестов (быстро, без БД)
   - **Option B:** Test container PostgreSQL для интеграционных тестов
   - **Recommendation:** Option A — unit-тесты с `InMemorySaver`, интеграционный тест в отдельном `spec.e2e.ts`

2. **thread_id для CommunicationGraph — хранить в БД?**
   - Telegram-бот в Phase 5 должен знать `applicationId` по `thread_id` для resume графа
   - **Recommendation:** `applicationId` = `thread_id` (уже принято в инструкциях), хранить маппинг `telegramChatId → applicationId` в `applications` таблице (добавить поле в Phase 6)

3. **Стриминг vs invoke для долгих графов?**
   - `invoke` проще, но блокирует до завершения
   - `stream` позволяет логировать прогресс по нодам
   - **Recommendation:** `stream` для `ResumeAdaptationGraph` и `CoverLetterGraph` (долгие вызовы LLM), `invoke` для простых цепочек

4. **Сколько чанков для RAG в CoverLetterGraph?**
   - k=5 стандартно, но письма короткие — достаточно k=3
   - **Recommendation:** `k=3` для `correspondence`, `k=2` для `resumes` — итого 5 чанков в контексте

5. **Retry policy на нодах LangGraph?**
   - `RetryPolicy` на ноды `analyzeJob`, `draft`, `refine` для transient OpenAI 429/500
   - **Recommendation:** `{ maxAttempts: 3 }` на каждой LLM-ноде через `addNode(..., node, { retryPolicy: { maxAttempts: 3 } })`

---

## Risks & Mitigation

- **Risk:** `PostgresSaver.setup()` подвисает при недоступной БД на старте
  - **Mitigation:** Обернуть в `try/catch` в `useFactory`, логировать warn, не бросать — приложение должно стартовать без checkpoint (деградирует до stateless)

- **Risk:** OpenAI rate limits (429) при параллельной обработке нескольких вакансий
  - **Mitigation:** BullMQ concurrency = 2 (добавить `WorkerOptions` в `AiProcessor`), `RetryPolicy` на нодах

- **Risk:** LangGraph checkpoint таблицы конфликтуют с TypeORM migrations
  - **Mitigation:** `PostgresSaver` создаёт таблицы в схеме `public` с именами `checkpoints`, `checkpoint_blobs` — не конфликтуют с TypeORM-сущностями

- **Risk:** `CommunicationGraph.start()` вызывается дважды для одного `applicationId` → duplicate interrupt
  - **Mitigation:** Проверять `snapshot.next.length > 0` перед `start()` — если граф уже на interrupt, возвращать существующий draft

- **Risk:** `@langchain/langgraph-checkpoint-postgres` не совместим с `@langchain/langgraph` 0.3.x
  - **Mitigation:** Зафиксировать версию в `package.json`, проверить changelog после установки

---

## Порядок выполнения

```
4.0 (зависимости + checkpointer) → 4.1 (OpenAIService) → 4.2 (RagService)
→ 4.3 (ResumeAdaptationGraph) → 4.4 (CoverLetterGraph) → 4.5 (CommunicationGraph)
→ 4.6 (AiProcessor) → 4.7 (AiModule финал)
```

4.3, 4.4, 4.5 **зависят** от 4.1 + 4.2 и могут выполняться **параллельно** между собой.

---

## Success Criteria

- [ ] `npm run build` — 0 ошибок
- [ ] `npm test` — все unit-тесты Phase 4 зелёные
- [ ] `ResumeAdaptationGraph.run(applicationId)` — создаёт запись в `resumes` с адаптированным содержимым
- [ ] `CoverLetterGraph.run(applicationId)` — `applications.coverLetter` не пустой
- [ ] `CommunicationGraph.start(applicationId)` — возвращает `{ draft: '...' }` и пауза в checkpoint
- [ ] `CommunicationGraph.resume(applicationId, text)` — `finalMessage` залогирован (sendMessage заглушка)
- [ ] BullMQ очередь `ai` обрабатывает задачи без unhandled rejection
- [ ] `application.ready` event эмитится → Phase 6 готова к реализации

## Notes for Atlas

- **Установить пакет первым:** `npm install @langchain/langgraph-checkpoint-postgres`
- `QdrantVectorStore` импортировать из `@langchain/community/vectorstores/qdrant` — отдельный пакет не нужен
- `CommunicationGraph.sendMessage` — заглушка в Phase 4 (`this.logger.log(finalMessage)`). Phase 5 заменяет на `GramjsService.sendMessage()` без изменения графа (только инжектировать `GramjsService`)
- `TelegramChannelScraper.parseJobPost()` заменить на LLM structured output в Phase 4.1 (после `OpenAIService`)
- `InMemorySaver` для unit-тестов: `import { MemorySaver } from '@langchain/langgraph'`
- Все LLM-промпты как именованные константы в верхней части файла графа — не inline строки
- `thread_id` конвенция: `applicationId` для ResumeAdaptation, `cover-{applicationId}` для CoverLetter, `applicationId` для Communication (разные графы — разные checkpoint записи по имени графа)
