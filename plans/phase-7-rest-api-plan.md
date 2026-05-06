# Plan: Phase 7 — REST API

**Создан:** 6 мая 2026
**Статус:** Ready for Atlas Execution

## Резюме

Добавить полноценный REST API поверх существующих репозиториев и сервисов. Инфраструктура уже готова: `ValidationPipe`, `ClassSerializerInterceptor`, `SwaggerModule` настроены в `main.ts`. Нужно создать сервисы-фасады для Jobs/Resumes/HRContacts, DTO-классы, контроллеры и подключить их к модулям.

## Контекст и анализ

**Ключевые файлы:**
- `src/main.ts` — bootstrap уже настроен, Swagger работает, ничего менять не нужно
- `src/app.module.ts` — нужно убедиться, что модули импортированы корректно
- `src/jobs/jobs.module.ts` — нет контроллера и сервиса-фасада
- `src/jobs/jobs.repository.ts` — публичный API: `findById`, `findBySource`, `findByStatus`, `findPaginated`, `upsert`, `updateStatus`
- `src/applications/applications.module.ts` — нет контроллера
- `src/applications/applications.service.ts` — `createFromJob`, event handlers
- `src/applications/applications.repository.ts` — `findById`, `findByStatus`, `findWithRelations`, `updateStatus`
- `src/communication/communication.service.ts` — `approveAndSend`, `reject`, `checkInbox`
- `src/resumes/resumes.module.ts` — нет контроллера и сервиса
- `src/resumes/resumes.repository.ts` — `findById`, `findLatest`, `save`
- `src/hr-contacts/hr-contacts.module.ts` — нет контроллера и сервиса
- `src/hr-contacts/hr-contacts.repository.ts` — `findById`, `findByJobId`, `save`

**Зависимости установлены:**
- `@nestjs/swagger` ^8.0.0
- `class-validator` ^0.14.1
- `class-transformer` ^0.5.1

**Паттерны проекта:**
- Тонкие контроллеры — вся логика в сервисах, запросы в репозиториях
- DTO с `class-validator` декораторами + `@ApiProperty()` для Swagger
- `ParseUUIDPipe` для параметров id
- `NotFoundException` при отсутствии записи
- Feature-module организация: dto/, controller, service — в папке фичи
- Экспортировать из модуля только то, что нужно другим

**Эндпоинты (целевой API):**
| Метод | Путь | Описание |
|---|---|---|
| GET | /api/jobs | Список вакансий (paginated, filter) |
| GET | /api/jobs/:id | Вакансия по ID |
| PATCH | /api/jobs/:id/status | Смена статуса вакансии |
| GET | /api/applications | Список заявок (filter by status) |
| GET | /api/applications/:id | Заявка с relations |
| POST | /api/applications | Создать заявку из вакансии |
| POST | /api/applications/:id/approve | Одобрить и отправить сообщение |
| POST | /api/applications/:id/reject | Отклонить |
| GET | /api/resumes | Список резюме |
| GET | /api/resumes/:id | Резюме по ID |
| POST | /api/resumes | Создать резюме |
| GET | /api/hr-contacts | Список HR-контактов (filter by jobId) |
| GET | /api/hr-contacts/:id | HR-контакт по ID |

---

## Фазы реализации

### Phase 7.1 — Jobs: сервис + DTO + контроллер

**Цель:** Выставить REST API для вакансий

**Файлы для создания:**
- `src/jobs/dto/find-jobs-query.dto.ts` — query params для GET /jobs
- `src/jobs/dto/update-job-status.dto.ts` — body для PATCH /jobs/:id/status
- `src/jobs/dto/job-response.dto.ts` — response DTO с `@Expose()` и `@ApiProperty()`
- `src/jobs/jobs.service.ts` — фасад над JobsRepository
- `src/jobs/jobs.controller.ts` — тонкий контроллер

**Файлы для изменения:**
- `src/jobs/jobs.module.ts` — добавить `JobsService`, `JobsController`

**Сервис `JobsService`:**
```typescript
findAll(query: FindJobsQueryDto): Promise<Job[]>
findById(id: string): Promise<Job>             // throws NotFoundException
updateStatus(id: string, dto: UpdateJobStatusDto): Promise<Job>
```

**Контроллер:**
```typescript
@Get()         findAll(@Query() query: FindJobsQueryDto)
@Get(':id')    findOne(@Param('id', ParseUUIDPipe) id: string)
@Patch(':id/status')  updateStatus(@Param('id', ParseUUIDPipe) id, @Body() dto)
```

**DTO `FindJobsQueryDto`:**
```typescript
@IsOptional() @IsEnum(JobStatus)  status?: JobStatus
@IsOptional() @IsEnum(JobSource)  source?: JobSource
@IsOptional() @Type(() => Number) @IsInt() @Min(0)  offset = 0
@IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)  limit = 20
```

**Шаги:**
1. Создать `src/jobs/dto/find-jobs-query.dto.ts`
2. Создать `src/jobs/dto/update-job-status.dto.ts` (`@IsEnum(JobStatus)`)
3. Создать `src/jobs/jobs.service.ts`
4. Создать `src/jobs/jobs.controller.ts` с `@ApiTags('jobs')`, `@ApiBearerAuth()`
5. Обновить `src/jobs/jobs.module.ts`: добавить контроллер и сервис, экспортировать `JobsService`

**Критерии приёмки:**
- [ ] `GET /api/jobs` возвращает массив вакансий с пагинацией
- [ ] `GET /api/jobs/:id` возвращает 404 для несуществующего ID
- [ ] `PATCH /api/jobs/:id/status` с невалидным enum возвращает 400
- [ ] Swagger `/api/docs` отображает тег `jobs`

---

### Phase 7.2 — Resumes: сервис + DTO + контроллер

**Цель:** Выставить REST API для управления резюме

**Файлы для создания:**
- `src/resumes/entities/resume.entity.ts` — если не существует, проверить содержимое
- `src/resumes/dto/create-resume.dto.ts`
- `src/resumes/dto/resume-response.dto.ts`
- `src/resumes/resumes.service.ts`
- `src/resumes/resumes.controller.ts`

**Файлы для изменения:**
- `src/resumes/resumes.module.ts` — добавить сервис и контроллер

**Сервис `ResumesService`:**
```typescript
findAll(): Promise<Resume[]>        // возвращает все резюме (findLatest или findAll)
findById(id: string): Promise<Resume>   // throws NotFoundException
create(dto: CreateResumeDto): Promise<Resume>
```

**DTO `CreateResumeDto`:**
```typescript
@IsString() @IsNotEmpty() content: string
@IsOptional() @IsInt() @Min(1)     version?: number
@IsOptional() @IsBoolean()         isBase?: boolean
```

**Контроллер:**
```typescript
@Get()       findAll()
@Get(':id')  findOne(@Param('id', ParseUUIDPipe) id)
@Post()      create(@Body() dto: CreateResumeDto)
```

**Шаги:**
1. Прочитать `src/resumes/entities/` — убедиться в наличии Resume entity
2. Создать `src/resumes/dto/create-resume.dto.ts`
3. Создать `src/resumes/resumes.service.ts`
4. Создать `src/resumes/resumes.controller.ts` с `@ApiTags('resumes')`
5. Обновить `src/resumes/resumes.module.ts`

**Критерии приёмки:**
- [ ] `POST /api/resumes` с пустым content возвращает 400
- [ ] `GET /api/resumes` возвращает список резюме
- [ ] `GET /api/resumes/:invalid-uuid` возвращает 400 (ParseUUIDPipe)

---

### Phase 7.3 — HRContacts: сервис + DTO + контроллер

**Цель:** Выставить REST API для HR-контактов

**Файлы для создания:**
- `src/hr-contacts/dto/find-hr-contacts-query.dto.ts`
- `src/hr-contacts/dto/hr-contact-response.dto.ts`
- `src/hr-contacts/hr-contacts.service.ts`
- `src/hr-contacts/hr-contacts.controller.ts`

**Файлы для изменения:**
- `src/hr-contacts/hr-contacts.module.ts` — добавить сервис и контроллер

**Сервис `HRContactsService`:**
```typescript
findAll(query: FindHRContactsQueryDto): Promise<HRContact[]>
findById(id: string): Promise<HRContact>    // throws NotFoundException
```

**DTO `FindHRContactsQueryDto`:**
```typescript
@IsOptional() @IsUUID() jobId?: string
@IsOptional() @Type(() => Number) @IsInt() @Min(0)  offset = 0
@IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)  limit = 20
```

**Контроллер:**
```typescript
@Get()       findAll(@Query() query: FindHRContactsQueryDto)
@Get(':id')  findOne(@Param('id', ParseUUIDPipe) id)
```

**Шаги:**
1. Создать `src/hr-contacts/dto/find-hr-contacts-query.dto.ts`
2. Создать `src/hr-contacts/hr-contacts.service.ts`
3. Создать `src/hr-contacts/hr-contacts.controller.ts` с `@ApiTags('hr-contacts')`
4. Обновить `src/hr-contacts/hr-contacts.module.ts`

**Критерии приёмки:**
- [ ] `GET /api/hr-contacts?jobId=<uuid>` фильтрует по jobId
- [ ] `GET /api/hr-contacts?jobId=not-a-uuid` возвращает 400

---

### Phase 7.4 — Applications: расширить сервис + DTO + контроллер

**Цель:** Выставить REST API для заявок, включая action-эндпоинты approve/reject

**Файлы для создания:**
- `src/applications/dto/create-application.dto.ts`
- `src/applications/dto/find-applications-query.dto.ts`
- `src/applications/dto/approve-application.dto.ts`
- `src/applications/dto/application-response.dto.ts`
- `src/applications/applications.controller.ts`

**Файлы для изменения:**
- `src/applications/applications.service.ts` — добавить методы `findAll`, `findById`
- `src/applications/applications.module.ts` — добавить контроллер, импортировать `CommunicationModule`

**Методы добавить в `ApplicationsService`:**
```typescript
findAll(query: FindApplicationsQueryDto): Promise<Application[]>
findById(id: string): Promise<Application>   // throws NotFoundException, with relations
```

**DTO `CreateApplicationDto`:**
```typescript
@IsUUID() jobId: string
@IsOptional() @IsUUID() hrContactId?: string
```

**DTO `ApproveApplicationDto`:**
```typescript
@IsOptional() @IsString() @MaxLength(4000) approvedText?: string
```

**Контроллер:**
```typescript
@Get()               findAll(@Query() query: FindApplicationsQueryDto)
@Get(':id')          findOne(@Param('id', ParseUUIDPipe) id)
@Post()              create(@Body() dto: CreateApplicationDto)
@Post(':id/approve') approve(@Param('id', ParseUUIDPipe) id, @Body() dto: ApproveApplicationDto)
@Post(':id/reject')  reject(@Param('id', ParseUUIDPipe) id)
```

**Важно:** `approve` вызывает `CommunicationService.approveAndSend(id, dto.approvedText)`, `reject` вызывает `CommunicationService.reject(id)`. Инжектировать `CommunicationService` в контроллер через конструктор — нет циклических зависимостей т.к. Communication не зависит от Applications напрямую через модуль.

**Шаги:**
1. Создать все DTO-файлы
2. Добавить `findAll` и `findById` в `ApplicationsService`
3. Создать `src/applications/applications.controller.ts`
4. Обновить `src/applications/applications.module.ts`: добавить контроллер, импортировать `CommunicationModule`

**Критерии приёмки:**
- [ ] `POST /api/applications` с несуществующим jobId обрабатывается (сервис выбросит ошибку)
- [ ] `GET /api/applications/:id` возвращает application с relations (job, resume, hrContact)
- [ ] `POST /api/applications/:id/approve` вызывает `CommunicationService.approveAndSend`
- [ ] `POST /api/applications/:id/reject` вызывает `CommunicationService.reject`

---

### Phase 7.5 — Swagger декораторы и финальная полировка

**Цель:** Обеспечить качественную документацию в Swagger UI

**Файлы для изменения (добавить `@ApiProperty` / `@ApiOperation` / `@ApiResponse`):**
- Все контроллеры из Phase 7.1–7.4
- Все DTO-файлы
- Entity-файлы (опционально — через response DTO предпочтительнее)

**Что добавить в контроллеры:**
```typescript
@ApiOperation({ summary: 'Get all jobs' })
@ApiResponse({ status: 200, type: [JobResponseDto] })
@ApiResponse({ status: 400, description: 'Invalid query params' })
```

**Что добавить в DTO:**
```typescript
@ApiProperty({ example: 'linkedin', enum: JobSource })
@IsEnum(JobSource)
source: JobSource
```

**Шаги:**
1. Проверить Swagger UI (`npm run start:dev` → `http://localhost:3000/api/docs`)
2. Добавить `@ApiOperation` и `@ApiResponse` ко всем эндпоинтам
3. Добавить `@ApiProperty` с примерами ко всем DTO-полям
4. Убедиться, что все enum-поля отображаются корректно
5. Проверить, что `@ApiBearerAuth()` на контроллерах не ломает документацию (auth пока нет, можно убрать если мешает)

**Критерии приёмки:**
- [ ] Swagger UI отображает все 4 тега: jobs, resumes, hr-contacts, applications
- [ ] Каждый эндпоинт имеет summary и response schemas
- [ ] Все enum-значения видны в Swagger dropdown
- [ ] `npm run build` проходит без ошибок TypeScript

---

## Открытые вопросы

1. **Нужна ли аутентификация на Phase 7?**
   - **Вариант A:** Без auth — просто оставить эндпоинты открытыми (v1 без фронта)
   - **Вариант B:** API key через header `X-API-Key` + Guard
   - **Рекомендация:** Вариант A — это v1 без фронтенда, auth — scope Phase 7+

2. **Circular dependency: ApplicationsController → CommunicationService**
   - ApplicationsModule должен импортировать CommunicationModule
   - CommunicationModule не импортирует ApplicationsModule → нет цикла
   - **Рекомендация:** Просто добавить `CommunicationModule` в imports ApplicationsModule

3. **Response enveloping**
   - `TransformInterceptor` (из SharedModule) уже оборачивает все ответы
   - Нужно убедиться, что он совместим со Swagger `@ApiResponse` типами

4. **`ResumesRepository.findLatest()` vs `findAll()`**
   - Текущий репозиторий имеет `findLatest()` — возможно, нет метода для всех резюме
   - Нужно проверить реализацию и, если необходимо, добавить `findAll()` в репозиторий

---

## Риски и митигация

- **Риск:** `CommunicationService.approveAndSend` и `reject` — долгие операции (LangGraph, Telegram)
  - **Митигация:** Контроллер возвращает `202 Accepted` немедленно, операция выполняется асинхронно через BullMQ

- **Риск:** Circular dependency при импорте CommunicationModule в ApplicationsModule
  - **Митигация:** Проверить граф зависимостей перед имплементацией — если цикл есть, использовать EventEmitter2

- **Риск:** `ClassSerializerInterceptor` может не исключать поля entity без явных `@Exclude()`
  - **Митигация:** Использовать response DTO с `@Expose()` вместо прямого возврата entity

---

## Критерии успеха

- [ ] Все 13 эндпоинтов работают (`GET /api/docs` отображает их все)
- [ ] `ValidationPipe` отклоняет невалидные запросы с HTTP 400
- [ ] `ParseUUIDPipe` отклоняет нон-UUID параметры с HTTP 400
- [ ] `NotFoundException` возвращает HTTP 404 с описательным сообщением
- [ ] `npm run build` завершается без ошибок
- [ ] TypeScript strict — нет `any` без явного обоснования

---

## Заметки для Atlas

- `main.ts` не трогать — Swagger и ValidationPipe уже настроены
- Следовать feature-module паттерну: dto/ подпапка внутри каждой фичи
- `JobsService` — новый файл, не путать с `ApplicationsService` который уже существует
- При добавлении `findAll`/`findById` в `ApplicationsService` — не трогать существующие методы (`createFromJob`, event handlers)
- `ResumesRepository` — проверить методы перед написанием `ResumesService`
- Тег Swagger для applications-approve/reject: использовать `@HttpCode(202)` + `@ApiResponse({ status: 202 })`
- При проверке на null после `findById` — выбросить `NotFoundException`, не возвращать null
