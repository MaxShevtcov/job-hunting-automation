---
applyTo: "src/queue/**,src/**/*.processor.ts"
---

# NestJS BullMQ / Queues Rules

## Queue definitions (in AppModule)
```typescript
BullModule.registerQueue(
  { name: 'scraper' },
  { name: 'ai' },
  { name: 'communication' },
)
```

## Processor structure
```typescript
@Processor('ai')
export class AiProcessor extends WorkerHost {
  private readonly logger = new Logger(AiProcessor.name);

  async process(job: Job<AdaptResumeJobData>): Promise<void> {
    try {
      await job.updateProgress(0);
      // ... work ...
      await job.updateProgress(100);
    } catch (err) {
      this.logger.error({ err, jobId: job.id }, 'AI processor failed');
      throw err; // BullMQ will retry per job options
    }
  }
}
```

## Job options: always set attempts + backoff
```typescript
await this.aiQueue.add('adapt-resume', payload, {
  attempts: 3,
  backoff: { type: 'exponential', delay: 2000 },
  removeOnComplete: 1000,
  removeOnFail: 5000,
});
```

## Recurring jobs (cron)
```typescript
// Register repeatable jobs in onModuleInit — use jobId to prevent duplicates
async onModuleInit(): Promise<void> {
  await this.scraperQueue.add('scrape-hh', {}, {
    repeat: { pattern: '0 */2 * * *' }, // every 2h
    jobId: 'scrape-hh-recurring',
  });
}
```

## Dead-letter handling
- On `@OnWorkerEvent('failed')`, log the failure and optionally push to a dead-letter queue for manual review.
- Never swallow errors silently.

## Fire-and-forget from services
```typescript
// ✅ Always catch to prevent unhandled rejection
this.queue.add('send-message', payload).catch((err) =>
  this.logger.error({ err }, 'Failed to enqueue send-message'),
);
```
