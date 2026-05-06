import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Resume } from './entities/resume.entity';

@Injectable()
export class ResumesRepository {
  constructor(@InjectRepository(Resume) private readonly repo: Repository<Resume>) {}

  findById(id: string): Promise<Resume | null> {
    return this.repo.findOneBy({ id });
  }

  findLatest(): Promise<Resume | null> {
    return this.repo.findOne({ order: { version: 'DESC' } });
  }

  findAll(): Promise<Resume[]> {
    return this.repo.find({ order: { createdAt: 'DESC' } });
  }

  save(resume: Partial<Resume>): Promise<Resume> {
    return this.repo.save(this.repo.create(resume));
  }
}
