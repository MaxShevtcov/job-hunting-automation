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

  findByHrContactUsernames(usernames: string[]): Promise<Application[]> {
    const query = this.repo
      .createQueryBuilder('application')
      .leftJoinAndSelect('application.hrContact', 'hrContact')
      .where('hrContact.telegramUsername IS NOT NULL');

    if (usernames.length > 0) {
      query.andWhere('hrContact.telegramUsername IN (:...usernames)', { usernames });
    }

    return query.getMany();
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

  create(data: Partial<Application>): Promise<Application> {
    return this.repo.save(this.repo.create(data));
  }

  findAll(status?: ApplicationStatus): Promise<Application[]> {
    return this.repo.find({
      where: status ? { status } : undefined,
      order: { createdAt: 'DESC' },
    });
  }
}
