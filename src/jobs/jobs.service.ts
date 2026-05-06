import { Injectable, NotFoundException } from '@nestjs/common';
import { JobsRepository } from './jobs.repository';
import { FindJobsQueryDto } from './dto/find-jobs-query.dto';
import { UpdateJobStatusDto } from './dto/update-job-status.dto';

@Injectable()
export class JobsService {
  constructor(private readonly jobsRepository: JobsRepository) {}

  async findAll(query: FindJobsQueryDto) {
    const [jobs] = await this.jobsRepository.findPaginated(
      query.offset,
      query.limit,
      query.status,
      query.source,
    );

    return jobs;
  }

  async findById(id: string) {
    const job = await this.jobsRepository.findById(id);
    if (!job) {
      throw new NotFoundException(`Job ${id} not found`);
    }

    return job;
  }

  async updateStatus(id: string, dto: UpdateJobStatusDto) {
    const job = await this.jobsRepository.findById(id);
    if (!job) {
      throw new NotFoundException(`Job ${id} not found`);
    }

    await this.jobsRepository.updateStatus(id, dto.status);
    return this.findById(id);
  }
}
