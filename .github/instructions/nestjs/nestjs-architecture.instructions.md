---
applyTo: "src/**/*.ts"
---

# NestJS Architecture Rules

## Module organization
- Organize by **feature module**, not technical layer. No top-level `controllers/` or `services/` dirs.
- Every feature has its own folder: `entity`, `dto/`, `*.service.ts`, `*.repository.ts`, `*.module.ts`, `*.controller.ts`.
- Export only what other modules actually need from a module.

```typescript
// ✅ Feature module
@Module({
  imports: [TypeOrmModule.forFeature([Job])],
  controllers: [JobsController],
  providers: [JobsService, JobsRepository],
  exports: [JobsService],
})
export class JobsModule {}
```

## Circular dependencies → forbidden
- If Module A needs Module B and vice versa, extract shared logic into `SharedModule` or emit an event via `EventEmitter2`.
- Never use `forwardRef()` as a routine fix — it masks design problems.

## Single responsibility
- One domain concern per service. If the class name contains "And", split it.
- Controllers orchestrate; services contain business logic; repositories contain queries.

## Repository pattern (mandatory)
- All TypeORM queries live in `*.repository.ts`. Services call repositories, not `Repository<T>` directly.

```typescript
// ✅
@Injectable()
export class JobsRepository {
  constructor(@InjectRepository(Job) private readonly repo: Repository<Job>) {}

  findBySource(source: JobSource): Promise<Job[]> {
    return this.repo.find({ where: { source } });
  }
}
```

## Event-driven decoupling
- Use `EventEmitter2` (`@nestjs/event-emitter`) for intra-process events.
- Always wrap `@OnEvent` handlers in `try/catch`; never rethrow.

```typescript
@OnEvent('job.found')
async handleJobFound(event: JobFoundEvent): Promise<void> {
  try {
    await this.queue.add('adapt-resume', event);
  } catch (err) {
    this.logger.error({ err }, 'Failed to enqueue adapt-resume');
  }
}
```
