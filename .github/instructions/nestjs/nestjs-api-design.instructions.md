---
applyTo: "src/**/*.controller.ts,src/**/*.dto.ts,src/**/*.interceptor.ts"
---

# NestJS API Design Rules

## Never return entities directly
- Use `@Exclude()` on sensitive entity fields + global `ClassSerializerInterceptor` (already registered in `main.ts`).
- For different response shapes, create explicit response DTOs with `@Expose()`.

```typescript
@Entity()
export class HRContact {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() name: string;
  @Column() @Exclude() linkedinPassword: string; // excluded automatically
}
```

## Thin controllers
- Controllers route requests and return results — no business logic.
- All logic lives in services; all query logic in repositories.

```typescript
@Controller('jobs')
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Get()
  findAll(@Query() query: FindJobsQueryDto): Promise<Job[]> {
    return this.jobsService.findAll(query);
  }
}
```

## DTO validation
```typescript
export class FindJobsQueryDto {
  @IsOptional() @IsString() @MaxLength(200) search?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 20;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) offset = 0;
  @IsOptional() @IsEnum(JobSource) source?: JobSource;
}
```

## Use built-in pipes for params
```typescript
@Get(':id')
findOne(@Param('id', ParseUUIDPipe) id: string): Promise<Job> {
  return this.jobsService.findById(id);
}
```

## Interceptors for cross-cutting concerns
- `TransformInterceptor` (response envelope) — already global in `SharedModule`.
- `TimeoutInterceptor` — add per-controller or per-route when needed.
- `CacheInterceptor` — for expensive read endpoints.

## Throw, don't return error objects
```typescript
// ✅
if (!job) throw new NotFoundException(`Job #${id} not found`);

// ❌
if (!job) return { error: 'not found' };
```
