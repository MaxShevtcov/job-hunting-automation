import { Injectable, Inject, Logger } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { existsSync, unlinkSync } from 'fs';
import { JobSource } from '../../jobs/enums/job-source.enum';
import { JobsRepository } from '../../jobs/jobs.repository';
import { HRContactsRepository } from '../../hr-contacts/hr-contacts.repository';
import { PlaywrightService } from '../playwright/playwright.service';
import { linkedinConfig } from '../../config/configuration';

@Injectable()
export class LinkedInScraper {
  private readonly logger = new Logger(LinkedInScraper.name);
  private readonly sessionPath = 'linkedin-session.json';

  constructor(
    private readonly playwrightService: PlaywrightService,
    private readonly jobsRepository: JobsRepository,
    private readonly hrContactsRepository: HRContactsRepository,
    @Inject(linkedinConfig.KEY)
    private readonly config: ConfigType<typeof linkedinConfig>,
  ) {}

  async scrapeVacancies(keywords: string, location = 'Russia'): Promise<number> {
    const storageState = existsSync(this.sessionPath) ? this.sessionPath : undefined;
    const context = await this.playwrightService.newContext(storageState);
    const page = await context.newPage();
    let savedCount = 0;

    try {
      if (!storageState) {
        if (!this.config.email || !this.config.password) {
          this.logger.warn('LinkedIn credentials are missing; skipping login');
          return 0;
        }

        await this.login(page);
        await context.storageState({ path: this.sessionPath });
      }

      const searchUrl = `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(keywords)}&location=${encodeURIComponent(location)}`;
      await page.goto(searchUrl);
      await this.humanDelay();

      const pageUrl = page.url();
      if (pageUrl.includes('/login') || (await this.pageHasAuthIssue(page))) {
        this.logger.warn('LinkedIn session expired or login required');
        if (existsSync(this.sessionPath)) {
          unlinkSync(this.sessionPath);
        }
        return 0;
      }

      const cards = page.locator('ul.jobs-search-results__list li, .jobs-search-results__list-item');
      const count = await cards.count();
      for (let index = 0; index < Math.min(count, 20); index++) {
        const card = cards.nth(index);
        const title = (await card.locator('a[data-control-name="job_card_company_link"], a.job-card-list__title, a.job-card-list__title').innerText().catch(() => '')).trim();
        const company = (await card.locator('.job-card-container__company-name, .job-card-list__company-name').innerText().catch(() => '')).trim() || 'LinkedIn';
        const href = await card.locator('a[data-control-name="job_card_company_link"], a.job-card-list__title').getAttribute('href');

        if (!title || !href) {
          continue;
        }

        const sourceId = href.split('/').filter(Boolean).pop() ?? title;
        const url = href.startsWith('http') ? href : `https://www.linkedin.com${href}`;

        const job = await this.jobsRepository.upsert({
          source: JobSource.LINKEDIN,
          sourceId,
          url,
          title,
          company,
          scrapedAt: new Date(),
        });

        const contact = await this.extractHrContact(page, company);
        if (contact) {
          await this.hrContactsRepository.save({
            company,
            jobId: job.id,
            linkedinUrl: contact.profileUrl,
            name: contact.name,
          });
        }

        savedCount++;
      }
    } catch (error: unknown) {
      this.logger.warn(`LinkedIn scraping failed: ${String(error)}`);
    } finally {
      await context.close();
    }

    return savedCount;
  }

  private async login(page: any): Promise<void> {
    await page.goto('https://www.linkedin.com/login');
    await this.humanDelay();
    await page.fill('input[name="session_key"]', this.config.email);
    await page.fill('input[name="session_password"]', this.config.password);
    await page.click('button[type="submit"]');
    await this.humanDelay();
  }

  private async pageHasAuthIssue(page: any): Promise<boolean> {
    const body = await page.locator('body').innerText().catch(() => '');
    return /login|sign in|captcha|challenge/i.test(body);
  }

  private async extractHrContact(page: any, company: string): Promise<{ name: string; profileUrl: string } | null> {
    const body = await page.locator('body').innerText().catch(() => '');
    if (/recruiter|hr|talent/i.test(body)) {
      return {
        name: 'LinkedIn Recruiter',
        profileUrl: page.url(),
      };
    }
    return null;
  }

  private async humanDelay(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 1500 + Math.floor(Math.random() * 3000)));
  }
}
