import { Injectable, Inject, Logger } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions';
import { JobsRepository } from '../../jobs/jobs.repository';
import { JobSource } from '../../jobs/enums/job-source.enum';
import { telegramChannelsConfig, telegramMtprotoConfig } from '../../config/configuration';
import { ChannelJobDto } from './dto/channel-job.dto';

@Injectable()
export class TelegramChannelScraper {
  private readonly logger = new Logger(TelegramChannelScraper.name);

  constructor(
    @Inject(telegramMtprotoConfig.KEY)
    private readonly mtprotoConfig: ConfigType<typeof telegramMtprotoConfig>,
    @Inject(telegramChannelsConfig.KEY)
    private readonly channelsConfig: ConfigType<typeof telegramChannelsConfig>,
    private readonly jobsRepository: JobsRepository,
  ) {}

  async scrapeAll(): Promise<number> {
    const client = new TelegramClient(
      new StringSession(this.mtprotoConfig.session),
      this.mtprotoConfig.apiId,
      this.mtprotoConfig.apiHash ?? '',
      { connectionRetries: 3 },
    );

    await client.connect();

    try {
      let savedCount = 0;
      for (const channel of this.channelsConfig.channels) {
        try {
          savedCount += await this.scrapeChannel(client, channel);
        } catch (error: unknown) {
          this.logger.warn(`Failed to scrape channel ${channel}: ${String(error)}`);
        }
      }
      return savedCount;
    } finally {
      await client.disconnect();
    }
  }

  private async scrapeChannel(client: TelegramClient, channelUsername: string): Promise<number> {
    const offsetDate = Math.floor((Date.now() - 2 * 60 * 60 * 1000) / 1000);
    const messages = await client.getMessages(channelUsername, {
      limit: 50,
      offsetDate,
    });

    let count = 0;
    for (const message of messages) {
      let text = '';
      if (typeof message.text === 'string') {
        text = message.text;
      } else if (message.text != null) {
        text = String(message.text);
      }
      if (!text || text.length < 50) {
        continue;
      }

      const parsed = this.parseJobPost(text, channelUsername);
      if (!parsed) {
        continue;
      }

      const sourceId = String(message.id);
      const url = `https://t.me/${channelUsername}/${sourceId}`;
      await this.jobsRepository.upsert({
        source: JobSource.TELEGRAM,
        sourceId,
        url,
        title: parsed.title,
        company: parsed.company ?? channelUsername,
        description: text,
        scrapedAt: new Date(),
        ...(parsed.requirements ? { requirements: parsed.requirements } : {}),
        ...(parsed.salary ? { salary: parsed.salary } : {}),
      });
      count++;
    }

    return count;
  }

  private parseJobPost(text: string, channel: string): ChannelJobDto | null {
    const titleMatch = text.match(/^(.{10,100})(?:\n|$)/);
    if (!titleMatch) {
      return null;
    }

    const salary = text.match(/\b(?:зп|salary|от|до|₽|USD|EUR)[^\n]*/i)?.[0]?.trim() ?? null;
    const requirements = text.match(/(?:требования|requirements|обязанности)[\s\S]{1,200}/i)?.[0]?.trim() ?? null;

    return {
      title: titleMatch[1].trim(),
      company: null,
      requirements,
      salary,
    };
  }
}
