import { Injectable, NotFoundException } from '@nestjs/common';
import { HRContactsRepository } from './hr-contacts.repository';
import { FindHRContactsQueryDto } from './dto/find-hr-contacts-query.dto';

@Injectable()
export class HRContactsService {
  constructor(private readonly hrContactsRepository: HRContactsRepository) {}

  async findAll(query: FindHRContactsQueryDto) {
    if (query.jobId) {
      return this.hrContactsRepository.findByJobId(query.jobId, query.offset, query.limit);
    }

    return this.hrContactsRepository.findAll(query.offset, query.limit);
  }

  async findById(id: string) {
    const contact = await this.hrContactsRepository.findById(id);
    if (!contact) {
      throw new NotFoundException(`HR contact ${id} not found`);
    }

    return contact;
  }
}
