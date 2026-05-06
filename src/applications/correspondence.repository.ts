import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, UpdateResult } from 'typeorm';
import { Correspondence } from './entities/correspondence.entity';

@Injectable()
export class CorrespondenceRepository {
  constructor(@InjectRepository(Correspondence) private readonly repo: Repository<Correspondence>) {}

  findById(id: string): Promise<Correspondence | null> {
    return this.repo.findOneBy({ id });
  }

  findByApplicationId(applicationId: string): Promise<Correspondence[]> {
    return this.repo.find({ where: { applicationId }, order: { createdAt: 'ASC' } });
  }

  findUnembedded(): Promise<Correspondence[]> {
    return this.repo
      .createQueryBuilder('correspondence')
      .where('correspondence.embeddedAt IS NULL')
      .orderBy('correspondence.createdAt', 'ASC')
      .getMany();
  }

  create(data: Partial<Correspondence>): Promise<Correspondence> {
    return this.repo.save(this.repo.create(data));
  }

  markEmbedded(id: string): Promise<UpdateResult> {
    return this.repo.update(id, { embeddedAt: () => 'CURRENT_TIMESTAMP' });
  }
}
