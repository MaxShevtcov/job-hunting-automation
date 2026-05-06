import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, UpdateResult } from 'typeorm';
import { Job } from './entities/job.entity';
import { JobSource } from './enums/job-source.enum';
import { JobStatus } from './enums/job-status.enum';

@Injectable()
export class JobsRepository {
  constructor(@InjectRepository(Job) private readonly repo: Repository<Job>) {}

  findById(id: string): Promise<Job | null> {
    return this.repo.findOneBy({ id });
  }

  findBySource(source: JobSource): Promise<Job[]> {
    return this.repo.find({ where: { source }, order: { scrapedAt: 'DESC' } });
  }

  async upsert(data: Partial<Job>): Promise<Job> {
    const result = await this.repo
      .createQueryBuilder()
      .insert()
      .into(Job)
      .values(data)
      .orUpdate(['title', 'company', 'description', 'requirements', 'salary', 'scrapedAt', 'status'], ['source', 'sourceId'])
      .returning('*')
      .execute();

    return result.generatedMaps[0] as Job;
  }

  updateStatus(id: string, status: JobStatus): Promise<UpdateResult> {
    return this.repo.update(id, { status });
  }

  findByStatus(status: JobStatus): Promise<Job[]> {
    return this.repo.find({ where: { status }, order: { scrapedAt: 'DESC' } });
  }

  findPaginated(
    offset: number,
    limit: number,
    status?: JobStatus,
    source?: JobSource,
  ): Promise<[Job[], number]> {
    const where: Partial<Record<'status' | 'source', JobStatus | JobSource>> = {};

    if (status) {
      where.status = status;
    }

    if (source) {
      where.source = source;
    }

    return this.repo.findAndCount({
      where: Object.keys(where).length ? (where as any) : undefined,
      order: { scrapedAt: 'DESC' },
      skip: offset,
      take: limit,
    });
  }
}
