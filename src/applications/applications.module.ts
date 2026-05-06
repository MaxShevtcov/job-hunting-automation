import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { JobsModule } from '../jobs/jobs.module';
import { ResumesModule } from '../resumes/resumes.module';
import { Application } from './entities/application.entity';
import { Correspondence } from './entities/correspondence.entity';
import { ApplicationsController } from './applications.controller';
import { ApplicationsRepository } from './applications.repository';
import { CorrespondenceRepository } from './correspondence.repository';
import { ApplicationsService } from './applications.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Application, Correspondence]),
    JobsModule,
    ResumesModule,
    BullModule.registerQueue({ name: 'ai' }),
    BullModule.registerQueue({ name: 'communication' }),
  ],
  controllers: [ApplicationsController],
  providers: [ApplicationsRepository, CorrespondenceRepository, ApplicationsService],
  exports: [ApplicationsRepository, CorrespondenceRepository, ApplicationsService],
})
export class ApplicationsModule {}
