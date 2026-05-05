import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { JobsModule } from '../../jobs/jobs.module';
import { HhApiService } from './hh-api.service';

@Module({
  imports: [HttpModule, JobsModule],
  providers: [HhApiService],
  exports: [HhApiService],
})
export class HhScraperModule {}
