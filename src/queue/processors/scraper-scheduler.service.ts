import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Cron } from '@nestjs/schedule';
import { Queue } from 'bullmq';

@Injectable()
export class ScraperSchedulerService {
  constructor(
    @InjectQueue('scraper') private readonly scraperQueue: Queue,
    @InjectQueue('communication') private readonly communicationQueue: Queue,
  ) {}

  @Cron('0 */2 * * *')
  async scheduleTelegram(): Promise<void> {
    await this.scraperQueue.add('scrape-telegram', {});
  }

  @Cron('*/30 * * * *')
  async scheduleCheckInbox(): Promise<void> {
    await this.communicationQueue.add('check-inbox', {});
  }

  @Cron('0 */2 * * *')
  async scheduleHh(): Promise<void> {
    await this.scraperQueue.add('scrape-hh', { keywords: 'backend разработчик' });
  }

  @Cron('0 */4 * * *')
  async scheduleHabr(): Promise<void> {
    await this.scraperQueue.add('scrape-habr', { keywords: 'backend' });
  }

  @Cron('0 */6 * * *')
  async scheduleLinkedin(): Promise<void> {
    await this.scraperQueue.add('scrape-linkedin', { keywords: 'backend engineer', location: 'Russia' });
  }
}
