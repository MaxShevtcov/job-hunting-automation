import { Injectable, NotFoundException } from '@nestjs/common';
import { ResumesRepository } from './resumes.repository';
import { CreateResumeDto } from './dto/create-resume.dto';

@Injectable()
export class ResumesService {
  constructor(private readonly resumesRepository: ResumesRepository) {}

  findAll() {
    return this.resumesRepository.findAll();
  }

  async findById(id: string) {
    const resume = await this.resumesRepository.findById(id);
    if (!resume) {
      throw new NotFoundException(`Resume ${id} not found`);
    }

    return resume;
  }

  create(dto: CreateResumeDto) {
    return this.resumesRepository.save(dto);
  }
}
