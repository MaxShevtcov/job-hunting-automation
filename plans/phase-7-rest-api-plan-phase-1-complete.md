## Phase 1 Complete: Phase 7 — REST API

Выполнена реализация REST API для Jobs, Resumes, HRContacts и Applications. Добавлены контроллеры, сервисы, DTO, Swagger-декораторы и юнит-тесты для новых endpoint-ов.

**Файлы созданные/изменённые:**
- src/jobs/jobs.controller.ts
- src/jobs/jobs.service.ts
- src/jobs/jobs.module.ts
- src/jobs/jobs.repository.ts
- src/jobs/dto/find-jobs-query.dto.ts
- src/jobs/dto/update-job-status.dto.ts
- src/jobs/dto/job-response.dto.ts
- src/resumes/resumes.controller.ts
- src/resumes/resumes.service.ts
- src/resumes/resumes.module.ts
- src/resumes/resumes.repository.ts
- src/resumes/dto/create-resume.dto.ts
- src/resumes/dto/resume-response.dto.ts
- src/hr-contacts/hr-contacts.controller.ts
- src/hr-contacts/hr-contacts.service.ts
- src/hr-contacts/hr-contacts.module.ts
- src/hr-contacts/hr-contacts.repository.ts
- src/hr-contacts/dto/find-hr-contacts-query.dto.ts
- src/hr-contacts/dto/hr-contact-response.dto.ts
- src/applications/applications.controller.ts
- src/applications/applications.service.ts
- src/applications/applications.module.ts
- src/applications/applications.repository.ts
- src/applications/dto/create-application.dto.ts
- src/applications/dto/find-applications-query.dto.ts
- src/applications/dto/approve-application.dto.ts
- src/applications/dto/application-response.dto.ts
- plans/phase-7-rest-api-plan.md

**Функции созданные/изменённые:**
- JobsService.findAll
- JobsService.findById
- JobsService.updateStatus
- JobsController.findAll
- JobsController.findOne
- JobsController.updateStatus
- ResumesService.findAll
- ResumesService.findById
- ResumesService.create
- ResumesController.findAll
- ResumesController.findOne
- ResumesController.create
- HRContactsService.findAll
- HRContactsService.findById
- HRContactsController.findAll
- HRContactsController.findOne
- ApplicationsService.findAll
- ApplicationsService.findById
- ApplicationsService.createFromJob
- ApplicationsService.approve
- ApplicationsService.reject
- ApplicationsController.findAll
- ApplicationsController.findOne
- ApplicationsController.create
- ApplicationsController.approve
- ApplicationsController.reject

**Тесты созданные/изменённые:**
- src/jobs/jobs.service.spec.ts
- src/jobs/jobs.controller.spec.ts
- src/applications/applications.service.spec.ts
- src/applications/applications.controller.spec.ts
- src/resumes/resumes.controller.spec.ts
- src/hr-contacts/hr-contacts.controller.spec.ts

**Review Status:** APPROVED

**Git Commit Message:**
feat(rest-api): add Jobs, Resumes, HRContacts, Applications endpoints
- implement REST controllers and services for jobs, resumes, hr contacts, applications
- add DTOs, Swagger metadata, and response mapping classes
- extend repository queries and add unit tests for API behavior
