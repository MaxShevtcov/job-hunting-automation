import { GramjsService } from './gramjs.service';
import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions';

type MockTelegramClient = {
  connect: jest.Mock;
  disconnect: jest.Mock;
  sendMessage: jest.Mock;
};

class MockFloodWaitError extends Error {
  constructor(public seconds: number) {
    super('Flood wait');
    this.name = 'FloodWaitError';
  }
}

const connectMock = jest.fn();
const disconnectMock = jest.fn();
const sendMessageMock = jest.fn();

jest.mock('telegram', () => ({
  TelegramClient: jest.fn(),
}));

jest.mock('telegram/sessions', () => ({
  StringSession: jest.fn(),
}));

describe('GramjsService', () => {
  let service: GramjsService;

  beforeEach(() => {
    process.env.TELEGRAM_API_ID = '123';
    process.env.TELEGRAM_API_HASH = 'hash';
    process.env.TELEGRAM_SESSION = 'session';

    (TelegramClient as unknown as jest.Mock).mockImplementation(() => ({
      connect: connectMock,
      disconnect: disconnectMock,
      sendMessage: sendMessageMock,
    }));

    (StringSession as unknown as jest.Mock).mockImplementation(() => ({
      _session: 'session',
    }));

    service = new GramjsService();
  });

  afterEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();
  });

  it('should connect the Telegram client on module init', async () => {
    await service.onModuleInit();

    expect(connectMock).toHaveBeenCalled();
  });

  it('should disconnect the Telegram client on module destroy', async () => {
    await service.onModuleDestroy();

    expect(disconnectMock).toHaveBeenCalled();
  });

  it('should retry sendMessage after flood wait and succeed', async () => {
    const sleepSpy = jest.spyOn(service as any, 'sleep').mockResolvedValue(undefined);

    sendMessageMock
      .mockRejectedValueOnce(new MockFloodWaitError(1))
      .mockRejectedValueOnce(new MockFloodWaitError(2))
      .mockResolvedValueOnce(undefined);

    await expect(service.sendMessage('hr_user', 'Hello')).resolves.toBeUndefined();
    expect(sendMessageMock).toHaveBeenCalledTimes(3);
    expect(sleepSpy).toHaveBeenCalledTimes(2);
  });

  it('should throw after three failed flood wait retries', async () => {
    const sleepSpy = jest.spyOn(service as any, 'sleep').mockResolvedValue(undefined);

    sendMessageMock
      .mockRejectedValueOnce(new MockFloodWaitError(1))
      .mockRejectedValueOnce(new MockFloodWaitError(1))
      .mockRejectedValueOnce(new MockFloodWaitError(1));

    await expect(service.sendMessage('hr_user', 'Hello')).rejects.toThrow('Flood wait');
    expect(sendMessageMock).toHaveBeenCalledTimes(3);
    expect(sleepSpy).toHaveBeenCalledTimes(2);
  });
});
