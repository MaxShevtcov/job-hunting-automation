import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Resume } from './entities/resume.entity';
import { ResumesRepository } from './resumes.repository';

@Module({
  imports: [TypeOrmModule.forFeature([Resume])],
  providers: [ResumesRepository],
  exports: [ResumesRepository],
})
export class ResumesModule {}
