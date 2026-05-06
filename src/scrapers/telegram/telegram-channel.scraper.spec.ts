import { TelegramChannelScraper } from './telegram-channel.scraper';
import { TelegramClient } from 'telegram';
import { JobsRepository } from '../../jobs/jobs.repository';

type Message = { id: number; text: string | null };

const connectMock = jest.fn();
const disconnectMock = jest.fn();
const getMessagesMock = jest.fn();

jest.mock('telegram', () => ({
  TelegramClient: jest.fn(),
}));

describe('TelegramChannelScraper', () => {
  let scraper: TelegramChannelScraper;
  let jobsRepository: { upsert: jest.Mock };

  beforeEach(() => {
    (TelegramClient as unknown as jest.Mock).mockImplementation(() => ({
      connect: connectMock,
      disconnect: disconnectMock,
      getMessages: getMessagesMock,
    }));

    jobsRepository = {
      upsert: jest.fn().mockResolvedValue(undefined),
    };

    scraper = new TelegramChannelScraper(
      { session: 'session', apiId: 123, apiHash: 'hash' } as any,
      { channels: ['channel1', 'channel2'] } as any,
      jobsRepository as unknown as JobsRepository,
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should scrape telegram messages, parse jobs, and save valid posts', async () => {
    const messages: Message[] = [
      {
        id: 1,
        text: 'Backend engineer at Acme Corp\nSalary: 200k RUB\nRequirements: Node.js, NestJS, tests',
      },
      { id: 2, text: 'Too short' },
      {
        id: 3,
        text: 'Frontend developer at X Corp\n💼 salary 150k RUB\nRequirements: React, TypeScript',
      },
    ];

    getMessagesMock.mockResolvedValue(messages);

    const result = await scraper.scrapeAll();

    expect(connectMock).toHaveBeenCalled();
    expect(disconnectMock).toHaveBeenCalled();
    expect(getMessagesMock).toHaveBeenCalledWith('channel1', expect.objectContaining({ limit: 50 }));
    expect(jobsRepository.upsert).toHaveBeenCalledTimes(2);
    expect(jobsRepository.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        source: expect.anything(),
        sourceId: '1',
        url: 'https://t.me/channel1/1',
        title: 'Backend engineer at Acme Corp',
      }),
    );
    expect(result).toBe(2);
  });

  it('should skip individual channel failures and continue scraping', async () => {
    getMessagesMock.mockResolvedValueOnce([{ id: 1, text: 'Backend engineer at Acme Corp\nSalary: 250k RUB\nRequirements: Node.js' }]);
    (TelegramClient as unknown as jest.Mock).mockImplementationOnce(() => ({
      connect: connectMock,
      disconnect: disconnectMock,
      getMessages: jest.fn().mockRejectedValue(new Error('channel failure')),
    }));

    const scraperInstance = new TelegramChannelScraper(
      { session: 'session', apiId: 123, apiHash: 'hash' } as any,
      { channels: ['good-channel', 'bad-channel'] } as any,
      jobsRepository as unknown as JobsRepository,
    );

    const result = await scraperInstance.scrapeAll();

    expect(result).toBe(0);
    expect(disconnectMock).toHaveBeenCalled();
  });
});
