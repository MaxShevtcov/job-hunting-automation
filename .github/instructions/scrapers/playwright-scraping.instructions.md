---
applyTo: "src/scrapers/linkedin/**/*.ts,src/scrapers/habr/**/*.ts"
---

# Playwright Scraping Rules

## PlaywrightService — singleton browser instance

```typescript
@Injectable()
export class PlaywrightService implements OnModuleInit, OnModuleDestroy {
  private browser: Browser | null = null;
  private readonly logger = new Logger(PlaywrightService.name);

  async onModuleInit(): Promise<void> {
    const chromium = addExtra(playwrightChromium);
    chromium.use(StealthPlugin());
    this.browser = await chromium.launch({ headless: true });
    this.logger.log('Playwright browser launched');
  }

  async onModuleDestroy(): Promise<void> {
    await this.browser?.close();
    this.logger.log('Playwright browser closed');
  }

  async newContext(): Promise<BrowserContext> {
    if (!this.browser) throw new Error('Browser not initialized');
    return this.browser.newContext({
      userAgent: this.randomUserAgent(),
      locale: 'ru-RU',
      timezoneId: 'Europe/Moscow',
      viewport: { width: 1366 + Math.floor(Math.random() * 200), height: 768 },
    });
  }
}
```

- One browser process for the entire app lifetime — never launch per-request.
- Always call `context.close()` in `finally` after scraping.

## Stealth setup (mandatory)

```typescript
import { addExtra } from 'playwright-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import { chromium as playwrightChromium } from 'playwright';

const chromium = addExtra(playwrightChromium);
chromium.use(StealthPlugin());
```

## Rate limiting — required between every action

```typescript
// Random delay 1.5–4.5 seconds between page interactions
function humanDelay(minMs = 1500, maxMs = 4500): Promise<void> {
  const ms = minMs + Math.random() * (maxMs - minMs);
  return new Promise((resolve) => setTimeout(resolve, ms));
}

await page.click(selector);
await humanDelay();
await page.fill(nextSelector, value);
await humanDelay();
```

## Never hardcode selectors — use data attributes or ARIA roles

```typescript
// ✅ Resilient
await page.getByRole('button', { name: /войти/i }).click();
await page.getByLabel('Email').fill(email);

// ❌ Fragile
await page.click('.login-form > div:nth-child(2) > button');
```

## Ban / captcha detection — graceful fallback

```typescript
async function detectBan(page: Page): Promise<boolean> {
  const url = page.url();
  const title = await page.title();
  return (
    url.includes('captcha') ||
    url.includes('checkpoint') ||
    title.toLowerCase().includes('blocked') ||
    (await page.$('[data-testid="captcha"]')) !== null
  );
}

// Inside scraper node: check after navigation
if (await detectBan(page)) {
  this.logger.warn('Ban detected — aborting scrape session');
  await context.close();
  return { jobs: [], error: 'ban_detected' };
}
```

## Session persistence (LinkedIn auth)

```typescript
// Save context state after successful login
await context.storageState({ path: 'linkedin-session.json' });

// Reuse on next launch — check file exists first
const sessionPath = 'linkedin-session.json';
const storageState = existsSync(sessionPath) ? sessionPath : undefined;
const context = await browser.newContext({ storageState });
```

- `linkedin-session.json` must be in `.gitignore` — already excluded via `*.session` pattern.
- Validate session is still active on first page load; re-login if expired.

## Scraper structure — each scraper is a separate `@Injectable()` service

```typescript
@Injectable()
export class LinkedInScraper {
  constructor(private readonly playwright: PlaywrightService) {}

  async scrapeJobs(query: string): Promise<ScrapedJob[]> {
    const context = await this.playwright.newContext();
    const page = await context.newPage();
    try {
      // ... scrape logic
      return jobs;
    } catch (err) {
      this.logger.error({ err }, 'LinkedIn scrape failed');
      return [];
    } finally {
      await context.close();
    }
  }
}
```

## Absolute rules

- Never throw from a scraper — return empty array + error flag.
- Never run concurrent page interactions on the same `Page` instance.
- Log ban events as `warn`, network errors as `error`, never swallow silently.
- `playwright-extra` and `puppeteer-extra-plugin-stealth` are already in `package.json`.
