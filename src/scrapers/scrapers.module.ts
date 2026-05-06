import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { JobsModule } from '../jobs/jobs.module';
import { HRContactsModule } from '../hr-contacts/hr-contacts.module';
import { HhScraperModule } from './hh/hh-scraper.module';
import { PlaywrightService } from './playwright/playwright.service';
import { TelegramChannelScraper } from './telegram/telegram-channel.scraper';
import { HabrScraper } from './habr/habr.scraper';
import { LinkedInScraper } from './linkedin/linkedin.scraper';
import { ScrapeProcessor } from '../queue/processors/scrape.processor';
import { ScraperSchedulerService } from '../queue/processors/scraper-scheduler.service';

@Module({
  imports: [
    BullModule.registerQueue({ name: 'scraper' }),
    BullModule.registerQueue({ name: 'communication' }),
    JobsModule,
    HRContactsModule,
    HhScraperModule,
  ],
  providers: [PlaywrightService, TelegramChannelScraper, HabrScraper, LinkedInScraper, ScrapeProcessor, ScraperSchedulerService],
  exports: [TelegramChannelScraper, HabrScraper, LinkedInScraper],
})
export class ScrapersModule {}
