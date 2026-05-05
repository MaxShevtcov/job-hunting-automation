import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Application } from './entities/application.entity';
import { Correspondence } from './entities/correspondence.entity';
import { ApplicationsRepository } from './applications.repository';
import { CorrespondenceRepository } from './correspondence.repository';

@Module({
  imports: [TypeOrmModule.forFeature([Application, Correspondence])],
  providers: [ApplicationsRepository, CorrespondenceRepository],
  exports: [ApplicationsRepository, CorrespondenceRepository],
})
export class ApplicationsModule {}
