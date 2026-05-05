---
applyTo: "src/**/*.spec.ts,test/**"
---

# NestJS Testing Rules

## Always use Test.createTestingModule
- Never instantiate services directly in tests — always go through DI.
- Never hit real database, Redis, Qdrant, or external APIs in unit tests.

```typescript
describe('JobsService', () => {
  let service: JobsService;
  let repo: jest.Mocked<JobsRepository>;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        JobsService,
        { provide: JobsRepository, useValue: { findById: jest.fn(), save: jest.fn() } },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
      ],
    }).compile();

    service = module.get(JobsService);
    repo = module.get(JobsRepository);
  });

  afterEach(() => jest.clearAllMocks());
});
```

## E2E tests: mirror production setup
```typescript
beforeAll(async () => {
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleFixture.createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
});
afterAll(() => app.close());
```

## Mock time for cron / token expiry tests
```typescript
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('should expire after 15 min', () => {
  jest.advanceTimersByTime(16 * 60 * 1000);
  expect(service.isTokenExpired(token)).toBe(true);
});
```

## Test behavior, not implementation
- Assert on outputs and side effects, not on internal method calls (unless testing delegation explicitly).
- Use `expect(repo.save).toHaveBeenCalledWith(expect.objectContaining({ status: 'pending' }))` over exact-object assertions when structure may vary.
