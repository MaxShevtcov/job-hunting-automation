---
applyTo: "src/communication/**/*.ts,src/telegram/**/*.ts"
---

# Telegram Communication Rules

## Two separate Telegram clients — never mix them

| Client | Package | Purpose |
|---|---|---|
| **gramjs** (`telegram`) | MTProto personal account | Send/receive messages to HR contacts |
| **nestjs-telegraf** | Bot API | Notify the user, receive /approve /reject |

## gramjs — session management (CRITICAL security)

```typescript
// ✅ Session string from env only — never from files, never hardcoded
@Injectable()
export class GramjsService implements OnModuleInit {
  private client: TelegramClient;

  constructor(
    @Inject(telegramMtprotoConfig.KEY)
    private readonly config: ConfigType<typeof telegramMtprotoConfig>,
  ) {}

  async onModuleInit(): Promise<void> {
    const session = new StringSession(this.config.session); // from env TELEGRAM_SESSION
    this.client = new TelegramClient(session, this.config.apiId, this.config.apiHash, {
      connectionRetries: 5,
    });
    await this.client.connect();
    this.logger.log('gramjs connected');
  }
}
```

- `TELEGRAM_SESSION`, `TELEGRAM_API_ID`, `TELEGRAM_API_HASH` — never logged.
- `*.session` and `*.session-journal` are in `.gitignore`.
- The string session is exported once at setup time; store it securely in env.

## gramjs — flood wait handling

```typescript
async sendMessageSafe(hrContact: string, text: string): Promise<void> {
  const maxRetries = 3;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      await this.client.sendMessage(hrContact, { message: text });
      return;
    } catch (err) {
      if (err instanceof FloodWaitError) {
        const waitMs = (err.seconds + 5) * 1000;
        this.logger.warn({ waitMs }, 'Flood wait — backing off');
        await new Promise((r) => setTimeout(r, waitMs));
      } else {
        throw err;
      }
    }
  }
  throw new Error(`Failed to send message after ${maxRetries} retries`);
}
```

- Never swallow `FloodWaitError` — always wait the required time.
- Do not batch more than 1 message per 2 seconds to the same recipient.

## nestjs-telegraf — bot handler structure

```typescript
@Update()
@Injectable()
export class TelegramBotService {
  constructor(
    private readonly applicationsService: ApplicationsService,
    @InjectBot() private readonly bot: Telegraf,
  ) {}

  @Command('approve')
  async onApprove(@Ctx() ctx: Context): Promise<void> {
    const [, applicationId] = ctx.message.text.split(' ');
    if (!applicationId) {
      await ctx.reply('Usage: /approve <applicationId>');
      return;
    }
    // Resume the LangGraph interrupt for this application
    await this.applicationsService.resumeWithApproval(applicationId);
    await ctx.reply(`Application ${applicationId} approved ✓`);
  }

  @Command('reject')
  async onReject(@Ctx() ctx: Context): Promise<void> {
    const [, applicationId] = ctx.message.text.split(' ');
    await this.applicationsService.resumeWithRejection(applicationId);
    await ctx.reply(`Application ${applicationId} rejected`);
  }
}
```

## Linking bot commands to LangGraph resume

```typescript
// ApplicationsService bridges bot commands → LangGraph
async resumeWithApproval(applicationId: string): Promise<void> {
  const application = await this.applicationsRepo.findById(applicationId);
  if (!application) throw new NotFoundException(applicationId);

  await this.communicationGraph.invoke(
    new Command({ resume: application.messageDraft }),
    { configurable: { thread_id: applicationId } },
  );
}
```

- Always validate `applicationId` format (`ParseUUIDPipe`) before passing to graph.
- The Telegram bot user must be the owner — validate `ctx.from.id` against config.

## Notification message format

```typescript
// Sent to user when LangGraph pauses at interrupt()
async notifyDraftReady(applicationId: string, draft: string): Promise<void> {
  const truncated = draft.length > 3000 ? draft.slice(0, 3000) + '…' : draft;
  await this.bot.telegram.sendMessage(
    this.config.ownerId,
    `📝 *Draft ready* for application \`${applicationId}\`:\n\n${truncated}\n\n` +
    `/approve ${applicationId} — send as-is\n` +
    `/reject ${applicationId} — discard`,
    { parse_mode: 'Markdown' },
  );
}
```

## Module separation

```typescript
// CommunicationModule — owns gramjs
@Module({
  providers: [GramjsService, CommunicationService],
  exports: [GramjsService],
})
export class CommunicationModule {}

// TelegramModule — owns nestjs-telegraf bot
@Module({
  imports: [TelegrafModule.forRootAsync({ ... }), ApplicationsModule],
  providers: [TelegramBotService],
})
export class TelegramModule {}
```

- `CommunicationModule` imports `ApplicationsModule` only if needed for lookups.
- `TelegramModule` imports `CommunicationModule` only if it needs to trigger sends directly.
- Do NOT import `TelegramModule` into `CommunicationModule` — this creates a circular dep.
