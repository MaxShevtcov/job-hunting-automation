import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, UpdateResult } from 'typeorm';
import { Application } from './entities/application.entity';
import { ApplicationStatus } from './enums/application-status.enum';

@Injectable()
export class ApplicationsRepository {
  constructor(@InjectRepository(Application) private readonly repo: Repository<Application>) {}

  findById(id: string): Promise<Application | null> {
    return this.repo.findOneBy({ id });
  }

  findByStatus(status: ApplicationStatus): Promise<Application[]> {
    return this.repo.find({ where: { status }, order: { createdAt: 'DESC' } });
  }

  async findWithRelations(id: string): Promise<Application | null> {
    return this.repo.findOne({
      where: { id },
      relations: ['job', 'hrContact', 'resume', 'correspondence'],
    });
  }

  updateStatus(id: string, status: ApplicationStatus): Promise<UpdateResult> {
    return this.repo.update(id, { status });
  }

  updateResume(id: string, resumeId: string): Promise<UpdateResult> {
    return this.repo.update(id, { resumeId });
  }

  updateDraft(id: string, draft: string): Promise<UpdateResult> {
    return this.repo.update(id, { messageDraft: draft });
  }

  updateCoverLetter(id: string, coverLetter: string): Promise<UpdateResult> {
    return this.repo.update(id, { coverLetter });
  }
}
