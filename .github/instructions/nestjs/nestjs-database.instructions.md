---
applyTo: "src/**/*.ts"
---

# NestJS Database & TypeORM Rules

## Migrations — mandatory
- `synchronize: false` always. Schema changes go through migrations only.
- Generate: `npm run migration:generate -- src/database/migrations/<Name>`
- Run automatically on startup via `migrationsRun: true` (already set in `AppModule`).

## Transactions for multi-step writes
```typescript
// ✅ Use DataSource.transaction()
async applyForJob(dto: CreateApplicationDto): Promise<Application> {
  return this.dataSource.transaction(async (manager) => {
    const app = await manager.save(Application, { ...dto, status: ApplicationStatus.PENDING });
    await manager.save(Correspondence, { applicationId: app.id, direction: 'out', content: dto.coverLetter });
    return app;
  });
}
```

## Avoid N+1 queries
- Always load relations via `relations` option or QueryBuilder `leftJoinAndSelect` — never access a lazy relation inside a loop.

```typescript
// ✅
return this.repo.find({
  where: { userId },
  relations: ['hrContact', 'job'],
  select: { id: true, status: true, job: { title: true, company: true } },
});
```

## Indexes on queried columns
```typescript
@Entity()
@Index(['source', 'sourceId'], { unique: true })
@Index(['status'])
export class Job {
  @Column({ type: 'enum', enum: JobSource })
  source: JobSource;

  @Column()
  @Index()
  status: JobStatus;
}
```

## Select only needed columns
- Never `find()` when you only need IDs or a summary — use `select` option or QueryBuilder `.select()`.

## Paginate large datasets
```typescript
const [items, total] = await this.repo.findAndCount({
  skip: (page - 1) * limit,
  take: limit,
  order: { scrapedAt: 'DESC' },
});
```
