import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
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
    private readonly eventEmitter: EventEmitter2,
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

  async findAll(query: { status?: ApplicationStatus }) {
    return this.applicationsRepository.findAll(query.status);
  }

  async findById(id: string) {
    const application = await this.applicationsRepository.findWithRelations(id);
    if (!application) {
      throw new NotFoundException(`Application ${id} not found`);
    }

    return application;
  }

  async createFromJob(jobId: string, hrContactId?: string) {
    const job = await this.jobsRepository.findById(jobId);
    if (!job) {
      throw new NotFoundException(`Job ${jobId} not found`);
    }

    const resume = await this.resumesRepository.findLatest();

    return this.applicationsRepository.create({
      jobId,
      hrContactId,
      resumeId: resume?.id,
      status: ApplicationStatus.PENDING,
    });
  }

  async approve(id: string, dto: { approvedText?: string }) {
    const application = await this.applicationsRepository.findById(id);
    if (!application) {
      throw new NotFoundException(`Application ${id} not found`);
    }

    this.eventEmitter.emit('communication.approve', {
      applicationId: id,
      approvedText: dto.approvedText,
    });
  }

  async reject(id: string) {
    const application = await this.applicationsRepository.findById(id);
    if (!application) {
      throw new NotFoundException(`Application ${id} not found`);
    }

    this.eventEmitter.emit('communication.reject', { applicationId: id });
  }
}
