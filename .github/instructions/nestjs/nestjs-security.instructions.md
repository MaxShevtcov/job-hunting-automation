---
applyTo: "src/**/*.ts"
---

# NestJS Security Rules

## Input validation (mandatory)
- Global `ValidationPipe` with `{ whitelist: true, forbidNonWhitelisted: true, transform: true }` — already set in `main.ts`.
- Every endpoint that accepts input MUST have a typed DTO with `class-validator` decorators.
- Never use `@Body() body: any`.

```typescript
export class CreateApplicationDto {
  @IsUUID()
  jobId: string;

  @IsUUID()
  resumeId: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  coverLetter?: string;
}
```

## Guards for auth / roles
- Register `JwtAuthGuard` and `RolesGuard` globally via `APP_GUARD`.
- Use `@Public()` decorator to opt out on public routes.
- Always validate user existence inside `JwtStrategy.validate()`.

## Rate limiting
- `ThrottlerGuard` is globally registered in `AppModule`.
- Override limits on sensitive endpoints with `@Throttle({ short: { limit: 5, ttl: 60_000 } })`.
- Use `@SkipThrottle()` on health check endpoints.

## Never log secrets
The following values must NEVER appear in logs:
`password`, `passwordHash`, `apiKey`, `session`, `TELEGRAM_SESSION`, `TELEGRAM_API_HASH`, `JWT_SECRET`, `accessToken`, `refreshToken`.

Pino redacts `authorization` headers automatically (configured in `SharedModule`).

## Helmet + CSP
- Already applied in `main.ts`. Do not remove or weaken CSP directives.

## Sanitize user HTML content
- Use `sanitize-html` before persisting any user-supplied rich text.

```typescript
import sanitizeHtml from 'sanitize-html';

const safe = sanitizeHtml(dto.content, { allowedTags: ['b', 'i', 'p', 'br'] });
```
