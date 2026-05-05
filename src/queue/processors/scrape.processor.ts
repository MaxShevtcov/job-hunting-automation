import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { TelegramChannelScraper } from '../../scrapers/telegram/telegram-channel.scraper';
import { HhApiService } from '../../scrapers/hh/hh-api.service';
import { HabrScraper } from '../../scrapers/habr/habr.scraper';
import { LinkedInScraper } from '../../scrapers/linkedin/linkedin.scraper';

@Injectable()
@Processor('scraper')
export class ScrapeProcessor extends WorkerHost {
  private readonly logger = new Logger(ScrapeProcessor.name);

  constructor(
    private readonly telegramChannelScraper: TelegramChannelScraper,
    private readonly hhApiService: HhApiService,
    private readonly habrScraper: HabrScraper,
    private readonly linkedInScraper: LinkedInScraper,
    private readonly eventEmitter: EventEmitter2,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    const data = job.data as { keywords?: string; location?: string };
    let count = 0;

    switch (job.name) {
      case 'scrape-telegram':
        count = await this.telegramChannelScraper.scrapeAll();
        this.logger.log(`Telegram: saved ${count} jobs`);
        if (count > 0) {
          this.eventEmitter.emit('job.found', { source: 'telegram', count });
        }
        break;
      case 'scrape-hh':
        count = await this.hhApiService.scrapeVacancies(data.keywords ?? 'backend');
        this.logger.log(`HH: saved ${count} jobs`);
        if (count > 0) {
          this.eventEmitter.emit('job.found', { source: 'hh', count });
        }
        break;
      case 'scrape-habr':
        count = await this.habrScraper.scrapeVacancies(data.keywords ?? 'backend');
        this.logger.log(`Habr: saved ${count} jobs`);
        if (count > 0) {
          this.eventEmitter.emit('job.found', { source: 'habr', count });
        }
        break;
      case 'scrape-linkedin':
        count = await this.linkedInScraper.scrapeVacancies(data.keywords ?? 'backend engineer', data.location ?? 'Russia');
        this.logger.log(`LinkedIn: saved ${count} jobs`);
        if (count > 0) {
          this.eventEmitter.emit('job.found', { source: 'linkedin', count });
        }
        break;
      default:
        this.logger.warn(`Unknown job name: ${job.name}`);
        break;
    }
  }
}
