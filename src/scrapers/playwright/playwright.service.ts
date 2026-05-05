import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { addExtra } from 'playwright-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import { chromium, Browser, BrowserContext } from 'playwright';

@Injectable()
export class PlaywrightService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PlaywrightService.name);
  private browser: Browser | null = null;

  async onModuleInit(): Promise<void> {
    const chromiumExtra = addExtra(chromium);
    chromiumExtra.use(StealthPlugin());
    this.browser = await chromiumExtra.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
    this.logger.log('Playwright browser launched');
  }

  async onModuleDestroy(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.logger.log('Playwright browser closed');
    }
  }

  async newContext(storageState?: string): Promise<BrowserContext> {
    if (!this.browser) {
      throw new Error('Playwright browser is not initialized');
    }

    return await this.browser.newContext({
      userAgent: this.getRandomUserAgent(),
      locale: 'ru-RU',
      timezoneId: 'Europe/Moscow',
      viewport: {
        width: 1366 + Math.floor(Math.random() * 200),
        height: 768 + Math.floor(Math.random() * 100),
      },
      storageState: storageState ?? undefined,
    });
  }

  private getRandomUserAgent(): string {
    const agents = [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1 Safari/605.1',
    ];
    return agents[Math.floor(Math.random() * agents.length)];
  }
}
