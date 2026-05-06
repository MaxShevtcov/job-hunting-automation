import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ApplicationsModule } from '../applications/applications.module';
import { JobsModule } from '../jobs/jobs.module';
import { QdrantModule } from './rag/qdrant.module';
import { ResumesModule } from '../resumes/resumes.module';
import { CHECKPOINTER_TOKEN, checkpointerProvider } from './langgraph/checkpointer.provider';
import { OpenAIService } from './llm/openai.service';

export { CHECKPOINTER_TOKEN };

@Module({
  imports: [
    BullModule.registerQueue({ name: 'ai' }),
    QdrantModule,
    JobsModule,
    ResumesModule,
    ApplicationsModule,
  ],
  providers: [checkpointerProvider, OpenAIService],
  exports: [CHECKPOINTER_TOKEN, OpenAIService],
})
export class AiModule {}
