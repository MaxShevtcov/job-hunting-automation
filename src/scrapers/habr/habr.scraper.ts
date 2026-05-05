import { Injectable, Logger } from '@nestjs/common';
import { PlaywrightService } from '../playwright/playwright.service';
import { JobsRepository } from '../../jobs/jobs.repository';
import { JobSource } from '../../jobs/enums/job-source.enum';

@Injectable()
export class HabrScraper {
  private readonly logger = new Logger(HabrScraper.name);

  constructor(
    private readonly playwrightService: PlaywrightService,
    private readonly jobsRepository: JobsRepository,
  ) {}

  async scrapeVacancies(searchQuery: string): Promise<number> {
    const context = await this.playwrightService.newContext();
    const page = await context.newPage();
    let savedCount = 0;

    try {
      const searchUrl = `https://career.habr.com/vacancies?q=${encodeURIComponent(searchQuery)}&type=all`;
      let pageIndex = 1;

      while (pageIndex <= 3) {
        await page.goto(`${searchUrl}&page=${pageIndex}`);
        await this.humanDelay();

        if (await this.detectBan(page)) {
          this.logger.warn('Habr ban or blocked response detected');
          return savedCount;
        }

        const cards = page.locator('article[class*="vacancy-card"], div[class*="vacancy-card"]');
        const count = await cards.count();
        if (count === 0) {
          break;
        }

        for (let index = 0; index < count; index++) {
          const card = cards.nth(index);
          const title = (await card.locator('a[href*="/vacancies/"]').innerText().catch(() => '')).trim();
          const href = await card.locator('a[href*="/vacancies/"]').getAttribute('href');
          const company = (await card.locator('[class*="company"] a, [class*="company"] span').innerText().catch(() => '')).trim();
          const salary = (await card.locator('[class*="salary"], .vacancy-card__salary').innerText().catch(() => '')).trim() || null;

          if (!title || !href) {
            continue;
          }

          const sourceId = href.split('/').filter(Boolean).pop() ?? title;
          const url = href.startsWith('http') ? href : `https://career.habr.com${href}`;

          await this.jobsRepository.upsert({
            source: JobSource.HABR,
            sourceId,
            url,
            title,
            company: company || 'Habr',
            scrapedAt: new Date(),
            ...(salary ? { salary } : {}),
          });
          savedCount++;
        }

        pageIndex += 1;
      }
    } catch (error: unknown) {
      this.logger.warn(`Habr scraping failed: ${String(error)}`);
    } finally {
      await context.close();
    }

    return savedCount;
  }

  private async humanDelay(): Promise<void> {
    const delay = 1500 + Math.floor(Math.random() * 3000);
    return new Promise((resolve) => setTimeout(resolve, delay));
  }

  private async detectBan(page: any): Promise<boolean> {
    const bodyText = await page.locator('body').innerText().catch(() => '');
    return /access denied|captcha|forbidden|403|blocked/i.test(bodyText);
  }
}
