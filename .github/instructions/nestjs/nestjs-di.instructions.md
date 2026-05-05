---
applyTo: "src/**/*.ts"
---

# NestJS Dependency Injection Rules

## Constructor injection — only
- Inject all dependencies via constructor parameters.
- Never use `@Inject()` on class properties (except `@Optional()` for genuinely optional deps).

```typescript
// ✅
@Injectable()
export class JobsService {
  constructor(
    private readonly jobsRepo: JobsRepository,
    private readonly eventEmitter: EventEmitter2,
  ) {}
}

// ❌ Property injection
@Injectable()
export class JobsService {
  @Inject()
  private jobsRepo: JobsRepository;
}
```

## Injection tokens for interfaces
- TypeScript interfaces are erased at runtime — they cannot be injection tokens.
- Use `Symbol` tokens or `abstract class` for interface-based injection.

```typescript
export const SCRAPER_SERVICE = Symbol('SCRAPER_SERVICE');

@Module({
  providers: [{ provide: SCRAPER_SERVICE, useClass: LinkedInScraper }],
  exports: [SCRAPER_SERVICE],
})
export class ScrapersModule {}

// Inject:
constructor(@Inject(SCRAPER_SERVICE) private scraper: IScraperService) {}
```

## Provider scopes
- Default to **singleton** (no `scope` option needed).
- Use `Scope.REQUEST` only when you genuinely need per-request isolation.
- For request context in singletons, prefer `nestjs-cls` over request-scoped providers.

## Module sharing
- Export a service from its module; import the module elsewhere — never provide the same service in two modules.

```typescript
// ✅ One module owns the service
@Module({ providers: [PlaywrightService], exports: [PlaywrightService] })
export class ScrapersModule {}

// ✅ Other modules import the module
@Module({ imports: [ScrapersModule] })
export class JobsModule {}
```
