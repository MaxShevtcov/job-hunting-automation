import { InjectQueue, OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ResumeAdaptationGraph } from '../../ai/langgraph/graphs/resume-adaptation.graph';
import { CoverLetterGraph } from '../../ai/langgraph/graphs/cover-letter.graph';

@Injectable()
@Processor('ai')
export class AiProcessor extends WorkerHost {
  private readonly logger = new Logger(AiProcessor.name);

  constructor(
    private readonly resumeAdaptationGraph: ResumeAdaptationGraph,
    private readonly coverLetterGraph: CoverLetterGraph,
    @InjectQueue('ai') private readonly aiQueue: Queue,
    private readonly eventEmitter: EventEmitter2,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    const { applicationId } = job.data as { applicationId: string };

    await job.updateProgress(10);

    switch (job.name) {
      case 'adapt-resume': {
        await this.resumeAdaptationGraph.run(applicationId);
        await job.updateProgress(50);
        await this.aiQueue.add('generate-cover-letter', { applicationId });
        await job.updateProgress(100);
        break;
      }
      case 'generate-cover-letter': {
        await this.coverLetterGraph.run(applicationId);
        await job.updateProgress(75);
        this.eventEmitter.emit('application.ready', { applicationId });
        await job.updateProgress(100);
        break;
      }
      default: {
        this.logger.warn(`Unknown job name: ${job.name}`);
        break;
      }
    }
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job, error: Error): void {
    this.logger.error(`AI job failed: ${job.name} (${job.id})`, error?.stack ?? undefined);
  }
}
