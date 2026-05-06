import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectBot, Update, Command, Ctx } from 'nestjs-telegraf';
import { Context, Telegraf } from 'telegraf';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { telegramOwnerConfig } from '../config/configuration';
import { ConfigType } from '@nestjs/config';

interface ApprovalPayload {
  applicationId: string;
  approvedText?: string;
}

interface RejectionPayload {
  applicationId: string;
}

@Update()
@Injectable()
export class TelegramBotService {
  private readonly logger = new Logger(TelegramBotService.name);

  constructor(
    @InjectBot() private readonly bot: Telegraf<Context>,
    private readonly eventEmitter: EventEmitter2,
    @Inject(telegramOwnerConfig.KEY)
    private readonly ownerConfig: ConfigType<typeof telegramOwnerConfig>,
  ) {}

  @Command('start')
  async onStart(@Ctx() ctx: Context): Promise<void> {
    await ctx.reply(
      'Job Hunting Automation Bot is ready.\n\n' +
        'Commands:\n' +
        '/approve <applicationId> [message] - approve draft and send to HR\n' +
        '/reject <applicationId> - reject draft\n' +
        '/list - list pending applications',
    );
  }

  @Command('approve')
  async onApprove(@Ctx() ctx: Context): Promise<void> {
    if (!this.isOwner(ctx)) {
      await ctx.reply('Unauthorized');
      return;
    }

    const message = ctx.message as any;
    const text = typeof message?.text === 'string' ? message.text : '';
    const args = text.split(' ').filter(Boolean);
    const applicationId = args[1];
    const approvedText = args.slice(2).join(' ').trim();

    if (!applicationId) {
      await ctx.reply('Usage: /approve <applicationId> [message]');
      return;
    }

    const payload: ApprovalPayload = { applicationId };
    if (approvedText) {
      payload.approvedText = approvedText;
    }

    this.eventEmitter.emit('communication.approve', payload);
    await ctx.reply(`Application ${applicationId} approved. Sending...`);
  }

  @Command('reject')
  async onReject(@Ctx() ctx: Context): Promise<void> {
    if (!this.isOwner(ctx)) {
      await ctx.reply('Unauthorized');
      return;
    }

    const message = ctx.message as any;
    const text = typeof message?.text === 'string' ? message.text : '';
    const args = text.split(' ').filter(Boolean);
    const applicationId = args[1];

    if (!applicationId) {
      await ctx.reply('Usage: /reject <applicationId>');
      return;
    }

    const payload: RejectionPayload = { applicationId };
    this.eventEmitter.emit('communication.reject', payload);
    await ctx.reply(`Application ${applicationId} rejected.`);
  }

  @Command('list')
  async onList(@Ctx() ctx: Context): Promise<void> {
    if (!this.isOwner(ctx)) {
      await ctx.reply('Unauthorized');
      return;
    }

    await ctx.reply('Listing pending applications is not implemented yet.');
  }

  async notifyDraft(applicationId: string, draft: string, roleName: string, companyName: string): Promise<void> {
    await this.bot.telegram.sendMessage(
      this.ownerConfig.chatId,
      `New communication draft for ${roleName} @ ${companyName} (ID: ${applicationId})\n\n${draft}\n\n` +
        `Approve with /approve ${applicationId} [text] or reject with /reject ${applicationId}`,
    );
  }

  @OnEvent('communication.draftReady')
  async handleDraftReady(payload: {
    applicationId: string;
    draft: string;
    roleName: string;
    companyName: string;
  }): Promise<void> {
    await this.notifyDraft(payload.applicationId, payload.draft, payload.roleName, payload.companyName);
  }

  private isOwner(ctx: Context): boolean {
    return Boolean(ctx.from?.id && ctx.from.id === this.ownerConfig.chatId);
  }
}
