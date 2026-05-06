import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ApplicationsModule } from '../applications/applications.module';
import { JobsModule } from '../jobs/jobs.module';
import { QdrantModule } from './rag/qdrant.module';
import { ResumesModule } from '../resumes/resumes.module';
import { CHECKPOINTER_TOKEN, checkpointerProvider } from './langgraph/checkpointer.provider';
import { OpenAIService } from './llm/openai.service';
import { RagService } from './rag/rag.service';
import { CorrespondenceEmbedService } from './correspondence-embed.service';
import { ResumeAdaptationGraph } from './langgraph/graphs/resume-adaptation.graph';
import { CoverLetterGraph } from './langgraph/graphs/cover-letter.graph';
import { CommunicationGraph } from './langgraph/graphs/communication.graph';
import { AiProcessor } from '../queue/processors/ai.processor';

export { CHECKPOINTER_TOKEN };

@Module({
  imports: [
    BullModule.registerQueue({ name: 'ai' }),
    QdrantModule,
    JobsModule,
    ResumesModule,
    ApplicationsModule,
  ],
  providers: [
    checkpointerProvider,
    OpenAIService,
    RagService,
    CorrespondenceEmbedService,
    ResumeAdaptationGraph,
    CoverLetterGraph,
    CommunicationGraph,
    AiProcessor,
  ],
  exports: [
    CHECKPOINTER_TOKEN,
    OpenAIService,
    RagService,
    ResumeAdaptationGraph,
    CoverLetterGraph,
    CommunicationGraph,
  ],
})
export class AiModule {}
