import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions';

@Injectable()
export class GramjsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GramjsService.name);
  private readonly client: TelegramClient;
  private static readonly maxSendAttempts = 3;

  constructor() {
    const apiId = Number(process.env.TELEGRAM_API_ID);
    const apiHash = process.env.TELEGRAM_API_HASH;
    const session = process.env.TELEGRAM_SESSION ?? '';

    if (!apiId || Number.isNaN(apiId)) {
      throw new Error('TELEGRAM_API_ID is required');
    }

    if (!apiHash) {
      throw new Error('TELEGRAM_API_HASH is required');
    }

    this.client = new TelegramClient(new StringSession(session), apiId, apiHash, {
      connectionRetries: 3,
    });
  }

  async onModuleInit(): Promise<void> {
    await this.client.connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.disconnect();
  }

  async sendMessage(hrUsername: string, text: string): Promise<void> {
    for (let attempt = 1; attempt <= GramjsService.maxSendAttempts; attempt++) {
      try {
        await this.client.sendMessage(hrUsername, { message: text });
        return;
      } catch (error: unknown) {
        if (!this.isFloodWaitError(error) || attempt === GramjsService.maxSendAttempts) {
          throw error;
        }

        const seconds = this.getFloodWaitSeconds(error) ?? 0;
        await this.sleep((seconds + 5) * 1000);
      }
    }
  }

  async getUnreadFromUsers(usernames: string[]): Promise<Array<{ username: string; text: string; date: Date }>> {
    const unreadMessages: Array<{ username: string; text: string; date: Date }> = [];

    for (const username of usernames) {
      try {
        const messages = await this.client.getMessages(username, { limit: 50 });
        for (const message of messages ?? []) {
          const isUnread = Boolean((message as any).unread);
          if (!isUnread) {
            continue;
          }

          const text = this.extractMessageText(message);
          if (!text) {
            continue;
          }

          const maybeMessage = message as { date?: unknown };
          const date = maybeMessage.date instanceof Date ? maybeMessage.date : new Date();
          unreadMessages.push({ username, text, date });
        }
      } catch (error: unknown) {
        this.logger.warn(`Failed to fetch unread messages for ${username}: ${String(error)}`);
      }
    }

    return unreadMessages;
  }

  private extractMessageText(message: unknown): string {
    if (typeof message !== 'object' || message === null) {
      return '';
    }

    const maybeMessage = message as { text?: unknown };
    if (typeof maybeMessage.text === 'string') {
      return maybeMessage.text;
    }

    return maybeMessage.text != null ? String(maybeMessage.text) : '';
  }

  private isFloodWaitError(error: unknown): boolean {
    return (
      error instanceof Error &&
      error.name === 'FloodWaitError' &&
      typeof (error as { seconds?: unknown }).seconds === 'number'
    );
  }

  private getFloodWaitSeconds(error: unknown): number | undefined {
    if (typeof error !== 'object' || error === null) {
      return undefined;
    }

    const maybeError = error as { seconds?: unknown };
    return typeof maybeError.seconds === 'number' ? maybeError.seconds : undefined;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
