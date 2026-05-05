import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HRContact } from './entities/hr-contact.entity';

@Injectable()
export class HRContactsRepository {
  constructor(@InjectRepository(HRContact) private readonly repo: Repository<HRContact>) {}

  findById(id: string): Promise<HRContact | null> {
    return this.repo.findOneBy({ id });
  }

  findByJobId(jobId: string): Promise<HRContact[]> {
    return this.repo.find({ where: { jobId } });
  }

  save(contact: Partial<HRContact>): Promise<HRContact> {
    return this.repo.save(this.repo.create(contact));
  }
}
