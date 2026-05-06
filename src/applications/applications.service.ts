import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ApplicationsRepository } from './applications.repository';
import { JobsRepository } from '../jobs/jobs.repository';
import { ResumesRepository } from '../resumes/resumes.repository';
import { JobStatus } from '../jobs/enums/job-status.enum';
import { ApplicationStatus } from './enums/application-status.enum';

@Injectable()
export class ApplicationsService {
  private readonly logger = new Logger(ApplicationsService.name);

  constructor(
    private readonly applicationsRepository: ApplicationsRepository,
    private readonly jobsRepository: JobsRepository,
    private readonly resumesRepository: ResumesRepository,
    @InjectQueue('ai') private readonly aiQueue: Queue,
    @InjectQueue('communication') private readonly communicationQueue: Queue,
  ) {}

  @OnEvent('job.found')
  async handleJobFound(payload: { source: string; count: number }): Promise<void> {
    try {
      const jobs = await this.jobsRepository.findByStatus(JobStatus.NEW);

      if (!jobs.length) {
        return;
      }

      for (const job of jobs) {
        const application = await this.createFromJob(job.id);
        await this.jobsRepository.updateStatus(job.id, JobStatus.MATCHED);
        await this.aiQueue.add('adapt-resume', { applicationId: application.id });
      }
    } catch (error) {
      this.logger.error('Failed to handle job.found', error?.stack ?? error);
    }
  }

  @OnEvent('application.ready')
  async handleApplicationReady(payload: { applicationId: string }): Promise<void> {
    try {
      await this.communicationQueue.add('send-message', { applicationId: payload.applicationId });
    } catch (error) {
      this.logger.error('Failed to handle application.ready', error?.stack ?? error);
    }
  }

  async createFromJob(jobId: string) {
    const resume = await this.resumesRepository.findLatest();

    return this.applicationsRepository.create({
      jobId,
      resumeId: resume?.id,
      status: ApplicationStatus.PENDING,
    });
  }
}
