import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ApplicationsModule } from '../applications/applications.module';
import { AiModule } from '../ai/ai.module';
import { GramjsService } from './gramjs.service';
import { CommunicationService } from './communication.service';
import { CommunicationProcessor } from '../queue/processors/communication.processor';

@Module({
  imports: [BullModule.registerQueue({ name: 'communication' }), AiModule, ApplicationsModule],
  providers: [GramjsService, CommunicationService, CommunicationProcessor],
  exports: [GramjsService, CommunicationService],
})
export class CommunicationModule {}
