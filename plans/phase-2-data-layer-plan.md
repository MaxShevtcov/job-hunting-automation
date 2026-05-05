# Plan: Phase 2 — Data Layer

**Created:** 2026-05-05
**Status:** Ready for Atlas Execution
**Depends on:** Phase 1 (Foundation) ✅ Complete

## Summary

Реализует весь слой данных: 5 TypeORM-сущностей, кастомные репозитории, `data-source.ts` для TypeORM CLI, начальную миграцию и обёртку `QdrantService`. После выполнения BullMQ-процессоры из Phase 3/4 смогут читать и писать данные через чистый API репозиториев.

## Context & Analysis

**Existing infrastructure:**
- `src/app.module.ts` — TypeORM настроен: `autoLoadEntities: true`, `synchronize: false`, `migrationsRun: true`, `migrations: ['dist/database/migrations/*.js']`
- `src/config/configuration.ts` — `databaseConfig` и `qdrantConfig` уже зарегистрированы через `registerAs`
- `src/config/validation.schema.ts` — `DB_*` и `QDRANT_*` vars уже валидированы
- `docker-compose.yml` — postgres:17-alpine и qdrant/qdrant:latest уже определены

**Key constraints:**
- `synchronize: false` — только миграции, никаких авто-изменений схемы
- Repository Pattern — сервисы никогда не трогают `Repository<T>` напрямую
- `autoLoadEntities: true` — достаточно `TypeOrmModule.forFeature([Entity])` в feature-модуле
- **HH.ru использует официальный REST API** (`https://api.hh.ru`), не Playwright. Аутентификация через OAuth2 (`HH_CLIENT_ID`, `HH_CLIENT_SECRET`, `HH_ACCESS_TOKEN`). `Job.sourceId` для `JobSource.HH` = ID вакансии из ответа API (`/vacancies/{id}`). Никакого браузера для HH.

**Entities from roadmap:**

| Entity | Ключевые поля |
|---|---|
| `Job` | source, url, title, company, description, requirements, salary, status, scrapedAt |
| `HRContact` | name, linkedinUrl, telegramUsername, company, jobId |
| `Resume` | content, version, isBase |
| `Application` | jobId, hrContactId, resumeId, coverLetter, status, messageDraft |
| `Correspondence` | applicationId, direction, content, platform, embeddedAt |

---

## Implementation Phases

### Phase 2.1: Enums и базовые типы

**Objective:** Определить все enum-типы до создания сущностей — они импортируются несколькими файлами.

**Files to Create:**
- `src/jobs/enums/job-source.enum.ts`
- `src/jobs/enums/job-status.enum.ts`
- `src/applications/enums/application-status.enum.ts`
- `src/applications/enums/correspondence-direction.enum.ts`
- `src/applications/enums/correspondence-platform.enum.ts`

**Steps:**

```typescript
// src/jobs/enums/job-source.enum.ts
export enum JobSource {
  LINKEDIN = 'linkedin',
  HH = 'hh',
  HABR = 'habr',
}

// src/jobs/enums/job-status.enum.ts
export enum JobStatus {
  NEW = 'new',
  MATCHED = 'matched',
  APPLIED = 'applied',
  REJECTED = 'rejected',
  ARCHIVED = 'archived',
}

// src/applications/enums/application-status.enum.ts
export enum ApplicationStatus {
  DRAFT = 'draft',
  PENDING = 'pending',
  APPLIED = 'applied',
  REPLIED = 'replied',
  OFFERED = 'offered',
  REJECTED = 'rejected',
}

// src/applications/enums/correspondence-direction.enum.ts
export enum CorrespondenceDirection {
  IN = 'in',
  OUT = 'out',
}

// src/applications/enums/correspondence-platform.enum.ts
export enum CorrespondencePlatform {
  TELEGRAM = 'telegram',
  LINKEDIN = 'linkedin',
  EMAIL = 'email',
}
```

**Acceptance Criteria:**
- [ ] Все enum файлы созданы, компилируются без ошибок
- [ ] Никаких строковых литералов в entity-файлах — только enum

---

### Phase 2.2: TypeORM Entities

**Objective:** Создать 5 entity-классов с правильными связями, индексами и TypeORM-декораторами.

**Files to Create:**
- `src/jobs/entities/job.entity.ts`
- `src/hr-contacts/entities/hr-contact.entity.ts`
- `src/resumes/entities/resume.entity.ts`
- `src/applications/entities/application.entity.ts`
- `src/applications/entities/correspondence.entity.ts`

**Entity schemas:**

```typescript
// src/jobs/entities/job.entity.ts
@Entity('jobs')
@Index(['source', 'sourceId'], { unique: true })  // дедупликация при скрапинге
@Index(['status'])
export class Job {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ type: 'enum', enum: JobSource })
  source: JobSource;

  @Column({ nullable: true })
  sourceId: string;              // внешний ID с платформы

  @Column({ unique: true })
  url: string;

  @Column() title: string;
  @Column() company: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  requirements: string;

  @Column({ nullable: true })
  salary: string;

  @Column({ type: 'enum', enum: JobStatus, default: JobStatus.NEW })
  status: JobStatus;

  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  scrapedAt: Date;

  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;

  @OneToMany(() => HRContact, (c) => c.job, { cascade: false })
  hrContacts: HRContact[];
}
```

```typescript
// src/hr-contacts/entities/hr-contact.entity.ts
@Entity('hr_contacts')
export class HRContact {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column() name: string;

  @Column({ nullable: true })
  @Index()
  linkedinUrl: string;

  @Column({ nullable: true })
  telegramUsername: string;

  @Column({ nullable: true })
  company: string;

  @Column()
  @Index()
  jobId: string;

  @ManyToOne(() => Job, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'jobId' })
  job: Job;

  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}
```

```typescript
// src/resumes/entities/resume.entity.ts
@Entity('resumes')
export class Resume {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ type: 'text' })
  content: string;              // Markdown или JSON строка

  @Column({ default: 1 })
  version: number;

  @Column({ default: false })
  isBase: boolean;              // базовое резюме — основа для адаптаций

  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}
```

```typescript
// src/applications/entities/application.entity.ts
@Entity('applications')
@Index(['jobId'])
@Index(['status'])
export class Application {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column() jobId: string;
  @ManyToOne(() => Job, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'jobId' })
  job: Job;

  @Column({ nullable: true }) hrContactId: string;
  @ManyToOne(() => HRContact, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'hrContactId' })
  hrContact: HRContact;

  @Column({ nullable: true }) resumeId: string;
  @ManyToOne(() => Resume, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'resumeId' })
  resume: Resume;

  @Column({ type: 'text', nullable: true })
  coverLetter: string;

  @Column({ type: 'text', nullable: true })
  messageDraft: string;          // черновик от LangGraph, ждёт approve

  @Column({ type: 'enum', enum: ApplicationStatus, default: ApplicationStatus.DRAFT })
  status: ApplicationStatus;

  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;

  @OneToMany(() => Correspondence, (c) => c.application, { cascade: ['insert'] })
  correspondence: Correspondence[];
}
```

```typescript
// src/applications/entities/correspondence.entity.ts
@Entity('correspondence')
@Index(['applicationId'])
export class Correspondence {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column() applicationId: string;
  @ManyToOne(() => Application, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'applicationId' })
  application: Application;

  @Column({ type: 'enum', enum: CorrespondenceDirection })
  direction: CorrespondenceDirection;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'enum', enum: CorrespondencePlatform, default: CorrespondencePlatform.TELEGRAM })
  platform: CorrespondencePlatform;

  @Column({ type: 'timestamptz', nullable: true })
  embeddedAt: Date;             // когда вектор залит в Qdrant

  @CreateDateColumn() createdAt: Date;
}
```

**Acceptance Criteria:**
- [ ] 5 entity-файлов компилируются без ошибок TypeScript
- [ ] Все FK объявлены через `@JoinColumn` с явным `name`
- [ ] Уникальный индекс `[source, sourceId]` на `Job` для дедупликации
- [ ] `@Exclude()` не нужен — нет sensitive полей в entities на этом этапе

---

### Phase 2.3: Custom Repositories

**Objective:** Создать репозиторий для каждой entity с доменно-специфичными query-методами.

**Files to Create:**
- `src/jobs/jobs.repository.ts`
- `src/hr-contacts/hr-contacts.repository.ts`
- `src/resumes/resumes.repository.ts`
- `src/applications/applications.repository.ts`
- `src/applications/correspondence.repository.ts`

**Pattern (одинаковый для всех):**

```typescript
// src/jobs/jobs.repository.ts
@Injectable()
export class JobsRepository {
  constructor(@InjectRepository(Job) private readonly repo: Repository<Job>) {}

  findById(id: string): Promise<Job | null> {
    return this.repo.findOneBy({ id });
  }

  findBySource(source: JobSource): Promise<Job[]> {
    return this.repo.find({ where: { source }, order: { scrapedAt: 'DESC' } });
  }

  // Upsert при скрапинге — дедупликация по [source, sourceId]
  async upsert(data: Partial<Job>): Promise<Job> {
    const result = await this.repo
      .createQueryBuilder()
      .insert()
      .into(Job)
      .values(data)
      .orUpdate(['title', 'company', 'description', 'requirements', 'salary', 'scrapedAt'], ['source', 'sourceId'])
      .returning('*')
      .execute();
    return result.generatedMaps[0] as Job;
  }

  updateStatus(id: string, status: JobStatus): Promise<UpdateResult> {
    return this.repo.update(id, { status });
  }

  findPaginated(offset: number, limit: number): Promise<[Job[], number]> {
    return this.repo.findAndCount({
      order: { scrapedAt: 'DESC' },
      skip: offset,
      take: limit,
    });
  }
}
```

```typescript
// src/applications/applications.repository.ts — дополнительные методы
findByStatus(status: ApplicationStatus): Promise<Application[]>;
findWithRelations(id: string): Promise<Application | null>; // join job + hrContact + resume
updateStatus(id: string, status: ApplicationStatus): Promise<UpdateResult>;
updateDraft(id: string, draft: string): Promise<UpdateResult>;
```

```typescript
// src/applications/correspondence.repository.ts
findByApplicationId(applicationId: string): Promise<Correspondence[]>;
findUnembedded(): Promise<Correspondence[]>; // embeddedAt IS NULL → для Qdrant upsert
markEmbedded(id: string): Promise<UpdateResult>;
```

**Acceptance Criteria:**
- [ ] Все 5 репозиториев — `@Injectable()` классы с конструктором
- [ ] Нет прямого обращения к `Repository<T>` вне этих файлов
- [ ] Методы `findUnembedded()` и `markEmbedded()` реализованы (нужны в Phase 4)

---

### Phase 2.4: Feature Modules

**Objective:** Упаковать entity + repository в NestJS-модули и зарегистрировать их в `AppModule`.

**Files to Create:**
- `src/jobs/jobs.module.ts`
- `src/hr-contacts/hr-contacts.module.ts`
- `src/resumes/resumes.module.ts`
- `src/applications/applications.module.ts`

**Pattern:**

```typescript
// src/jobs/jobs.module.ts
@Module({
  imports: [TypeOrmModule.forFeature([Job])],
  providers: [JobsRepository],
  exports: [JobsRepository],
})
export class JobsModule {}
```

```typescript
// src/applications/applications.module.ts
@Module({
  imports: [TypeOrmModule.forFeature([Application, Correspondence])],
  providers: [ApplicationsRepository, CorrespondenceRepository],
  exports: [ApplicationsRepository, CorrespondenceRepository],
})
export class ApplicationsModule {}
```

**Update `src/app.module.ts`:** добавить все 4 модуля в `imports[]`.

**Acceptance Criteria:**
- [ ] `npm run build` проходит без ошибок
- [ ] `autoLoadEntities: true` подхватывает все entities через `forFeature`
- [ ] Никакой циклической зависимости между модулями

---

### Phase 2.5: data-source.ts + Initial Migration

**Objective:** Создать `DataSource` для TypeORM CLI и сгенерировать + запустить начальную миграцию.

**File to Create:**
- `src/database/data-source.ts`

```typescript
// src/database/data-source.ts
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';

dotenv.config();

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT ?? '5432', 10),
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  synchronize: false,
  entities: ['src/**/*.entity.ts'],
  migrations: ['src/database/migrations/*.ts'],
});
```

**Generate migration:**
```bash
npm run migration:generate -- src/database/migrations/InitialSchema
```

**Verify migration contains:**
- `CREATE TABLE jobs` с enum-колонками `source`, `status`
- `CREATE TABLE hr_contacts` с FK на `jobs`
- `CREATE TABLE resumes`
- `CREATE TABLE applications` с FK на `jobs`, `hr_contacts`, `resumes`
- `CREATE TABLE correspondence` с FK на `applications`
- Все индексы из entity-декораторов

**Acceptance Criteria:**
- [ ] `npm run migration:generate` создаёт непустой файл миграции
- [ ] `npm run migration:run` применяет без ошибок к чистой БД
- [ ] `npm run migration:run` идемпотентен (повторный запуск — no-op)

---

### Phase 2.6: QdrantService

**Objective:** Создать injectable-обёртку над Qdrant-клиентом с методами для трёх коллекций RAG.

**Files to Create:**
- `src/ai/rag/qdrant.constants.ts`
- `src/ai/rag/qdrant.service.ts`
- `src/ai/rag/qdrant.module.ts` (или включить в `AiModule`)

```typescript
// src/ai/rag/qdrant.constants.ts
export const QDRANT_COLLECTIONS = {
  resumes: 'resumes',
  jobs: 'jobs',
  correspondence: 'correspondence',
} as const;

export type QdrantCollection = (typeof QDRANT_COLLECTIONS)[keyof typeof QDRANT_COLLECTIONS];

// Размерность text-embedding-3-small
export const EMBEDDING_DIMENSIONS = 1536;
```

```typescript
// src/ai/rag/qdrant.service.ts
@Injectable()
export class QdrantService implements OnModuleInit {
  private readonly logger = new Logger(QdrantService.name);
  private client: QdrantClient;

  constructor(
    @Inject(qdrantConfig.KEY)
    private readonly config: ConfigType<typeof qdrantConfig>,
  ) {}

  async onModuleInit(): Promise<void> {
    this.client = new QdrantClient({ url: this.config.url, apiKey: this.config.apiKey || undefined });
    await this.ensureCollections();
  }

  // Создаёт коллекции если не существуют — идемпотентно
  private async ensureCollections(): Promise<void> {
    const existing = await this.client.getCollections();
    const names = existing.collections.map((c) => c.name);

    for (const name of Object.values(QDRANT_COLLECTIONS)) {
      if (!names.includes(name)) {
        await this.client.createCollection(name, {
          vectors: { size: EMBEDDING_DIMENSIONS, distance: 'Cosine' },
        });
        this.logger.log(`Qdrant collection "${name}" created`);
      }
    }
  }

  async upsert(
    collection: QdrantCollection,
    id: string,
    vector: number[],
    payload: Record<string, unknown>,
  ): Promise<void> {
    await this.client.upsert(collection, {
      wait: true,
      points: [{ id, vector, payload }],
    });
  }

  async search(
    collection: QdrantCollection,
    vector: number[],
    limit = 5,
    filter?: Record<string, unknown>,
  ): Promise<Array<{ id: string; score: number; payload: Record<string, unknown> }>> {
    const results = await this.client.search(collection, { vector, limit, filter, with_payload: true });
    return results.map((r) => ({
      id: String(r.id),
      score: r.score,
      payload: r.payload as Record<string, unknown>,
    }));
  }

  async delete(collection: QdrantCollection, id: string): Promise<void> {
    await this.client.delete(collection, { wait: true, points: [id] });
  }
}
```

```typescript
// src/ai/rag/qdrant.module.ts
@Module({
  providers: [QdrantService],
  exports: [QdrantService],
})
export class QdrantModule {}
```

**Update `src/app.module.ts`:** добавить `QdrantModule` в `imports[]`.

**Acceptance Criteria:**
- [ ] `QdrantService.onModuleInit()` создаёт 3 коллекции при старте если их нет
- [ ] Повторный запуск — коллекции не дублируются (idempotent)
- [ ] `upsert()` и `search()` типизированы — нет `any`
- [ ] `apiKey` не логируется (только `url` при старте)

---

## Open Questions

1. **`Resume.content` — Markdown или JSON?**
   - **Option A:** `text` — хранить Markdown → просто индексировать в Qdrant
   - **Option B:** `jsonb` — структурированный JSON (секции, навыки) → гибче для LangGraph
   - **Recommendation:** `text` (Markdown) для v1 — LangGraph работает с текстом, легче отлаживать

2. **Soft delete для `Job`?**
   - **Option A:** Добавить `deletedAt: Date | null` + `@DeleteDateColumn()` сейчас
   - **Option B:** Хватит поля `status = ARCHIVED`
   - **Recommendation:** Option B — проще, статус достаточен для v1

3. **`QdrantModule` — отдельный или внутри `AiModule`?**
   - **Recommendation:** Отдельный `QdrantModule` с `exports: [QdrantService]` — Phase 4 (`AiModule`) и Phase 6 (`ApplicationsModule`) оба будут его импортировать

---

## Risks & Mitigation

- **Risk:** Миграция генерируется из `src/**/*.entity.ts` — если entity в неправильном месте, CLI её не найдёт
  - **Mitigation:** Строго держать `*.entity.ts` в `src/<module>/entities/`
- **Risk:** `@Index(['source', 'sourceId'])` — если `sourceId` NULL для части записей, уникальный индекс не сработает как ожидается
  - **Mitigation:** Сделать `sourceId` `NOT NULL` с дефолтом из URL (хэш или slug)
- **Risk:** Qdrant `ensureCollections()` при недоступном сервисе бросит и сломает старт
  - **Mitigation:** Обернуть в try/catch с `warn`-логом — приложение стартует, RAG будет недоступен до reconnect

## Success Criteria

- [ ] `npm run build` — 0 ошибок TypeScript
- [ ] `docker-compose up && npm run start:dev` — все 5 таблиц созданы, 3 Qdrant-коллекции инициализированы
- [ ] `npm run migration:generate` генерирует пустую дельту (схема в sync)
- [ ] Phase 3 (scrapers) и Phase 4 (AI) могут быть начаты независимо

## Notes for Atlas

- **Порядок выполнения строго**: 2.1 → 2.2 → 2.3 → 2.4 → 2.5 → 2.6. Entity нужны до repositories, repositories до modules, modules до migration.
- `npm run migration:generate` требует запущенного PostgreSQL — используй `docker-compose up postgres -d` перед генерацией.
- После добавления всех модулей в `AppModule` проверь `npm run build` перед генерацией миграции — TypeORM CLI работает с compiled JS.
- `QdrantModule` — `exports: [QdrantService]` обязательно, иначе Phase 4 не сможет его импортировать.
- **HH.ru ≠ Playwright**: Phase 3 создаст `HhApiService` (HTTP-клиент к `https://api.hh.ru`), не `HhScraper`. `PlaywrightService` используется только для LinkedIn и Habr Карьера. `Job.sourceId` для HH = строковый ID вакансии из поля `id` ответа API.
