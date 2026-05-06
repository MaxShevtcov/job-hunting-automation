import { Test, TestingModule } from '@nestjs/testing';
import { TelegramBotService } from './telegram-bot.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigModule } from '@nestjs/config';
import { telegramOwnerConfig } from '../config/configuration';
import { TelegrafModule, getBotToken } from 'nestjs-telegraf';

const mockCtx = (fromId: number, text: string) => ({
  message: { text },
  from: { id: fromId },
  reply: jest.fn().mockResolvedValue(undefined),
});

describe('TelegramBotService', () => {
  let service: TelegramBotService;
  let eventEmitter: EventEmitter2;
  const sendMessageMock = jest.fn();

  beforeEach(async () => {
    process.env.TELEGRAM_OWNER_CHAT_ID = '1';
    const module: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ load: [telegramOwnerConfig] }),
        TelegrafModule.forRootAsync({
          useFactory: () => ({ token: 'bot-token', launchOptions: false }),
          inject: [],
        }),
      ],
      providers: [
        TelegramBotService,
        { provide: EventEmitter2, useValue: new EventEmitter2() },
      ],
    }).compile();

    const bot = module.get(getBotToken()) as any;
    bot.telegram = { sendMessage: sendMessageMock };

    service = module.get<TelegramBotService>(TelegramBotService);
    eventEmitter = module.get<EventEmitter2>(EventEmitter2);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should reject commands from non-owner', async () => {
    const ctx = mockCtx(999, '/approve app-1');

    await service.onApprove(ctx as any);

    expect(ctx.reply).toHaveBeenCalledWith('Unauthorized');
  });

  it('should emit approve event for owner', async () => {
    const ctx = mockCtx(1, '/approve app-1 approved text');
    const emitSpy = jest.spyOn(eventEmitter, 'emit');

    await service.onApprove(ctx as any);

    expect(emitSpy).toHaveBeenCalledWith('communication.approve', {
      applicationId: 'app-1',
      approvedText: 'approved text',
    });
    expect(ctx.reply).toHaveBeenCalledWith('Application app-1 approved. Sending...');
  });

  it('should emit reject event for owner', async () => {
    const ctx = mockCtx(1, '/reject app-1');
    const emitSpy = jest.spyOn(eventEmitter, 'emit');

    await service.onReject(ctx as any);

    expect(emitSpy).toHaveBeenCalledWith('communication.reject', {
      applicationId: 'app-1',
    });
    expect(ctx.reply).toHaveBeenCalledWith('Application app-1 rejected.');
  });

  it('should send draft notification', async () => {
    await service.notifyDraft('app-1', 'draft text', 'Backend Engineer', 'Acme');

    expect(sendMessageMock).toHaveBeenCalledWith(
      expect.any(Number),
      expect.stringContaining('New communication draft for Backend Engineer @ Acme (ID: app-1)'),
    );
  });
});
