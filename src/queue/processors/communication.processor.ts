import { InjectQueue, OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { CommunicationService } from '../../communication/communication.service';

@Injectable()
@Processor('communication')
export class CommunicationProcessor extends WorkerHost {
  private readonly logger = new Logger(CommunicationProcessor.name);

  constructor(
    private readonly communicationService: CommunicationService,
    @InjectQueue('communication') private readonly communicationQueue: Queue,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    const applicationId = job.data.applicationId as string;

    switch (job.name) {
      case 'send-message':
        await this.communicationService.initiateCommunication(applicationId);
        break;
      case 'check-inbox':
        await this.communicationService.checkInbox();
        break;
      default:
        this.logger.warn(`Unknown communication job name: ${job.name}`);
        break;
    }
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job, error: Error): void {
    this.logger.error(`Communication job failed: ${job.name} (${job.id})`, error?.stack ?? undefined);
  }
}
