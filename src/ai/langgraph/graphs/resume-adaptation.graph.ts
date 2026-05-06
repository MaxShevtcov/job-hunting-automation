import { Inject, Injectable } from '@nestjs/common';
import { Annotation, StateGraph, START, END } from '@langchain/langgraph';
import { Document } from '@langchain/core/documents';
import { PostgresSaver } from '@langchain/langgraph-checkpoint-postgres';
import { ApplicationStatus } from '../../../applications/enums/application-status.enum';
import { ApplicationsRepository } from '../../../applications/applications.repository';
import { JobsRepository } from '../../../jobs/jobs.repository';
import { OpenAIService } from '../../llm/openai.service';
import { RagService } from '../../rag/rag.service';
import { ResumesRepository } from '../../../resumes/resumes.repository';
import { CHECKPOINTER_TOKEN } from '../checkpointer.provider';
import { QDRANT_COLLECTIONS } from '../../rag/qdrant.constants';

const ResumeAdaptationState = Annotation.Root({
  applicationId: Annotation<string>(),
  jobDescription: Annotation<string>(),
  requirements: Annotation<string>(),
  baseResumeContent: Annotation<string>(),
  skillsAnalysis: Annotation<string>(),
  retrievedContext: Annotation<string>(),
  adaptedResumeContent: Annotation<string>(),
  error: Annotation<string>(),
});

@Injectable()
export class ResumeAdaptationGraph {
  private readonly graph = this.buildGraph();

  constructor(
    private readonly openAIService: OpenAIService,
    private readonly ragService: RagService,
    private readonly applicationsRepository: ApplicationsRepository,
    private readonly jobsRepository: JobsRepository,
    private readonly resumesRepository: ResumesRepository,
    @Inject(CHECKPOINTER_TOKEN)
    private readonly checkpointer: PostgresSaver | false,
  ) {}

  async run(applicationId: string) {
    return this.graph.invoke({ applicationId });
  }

  private buildGraph() {
    const graph = new StateGraph(ResumeAdaptationState)
      .addNode('loadData', async (state) => {
        try {
          if (!state.applicationId) {
            return { error: 'Application id is required' };
          }

          const application = await this.applicationsRepository.findById(
            state.applicationId,
          );

          if (!application) {
            return {
              error: `Application ${state.applicationId} not found`,
            };
          }

          const job = await this.jobsRepository.findById(application.jobId);
          if (!job) {
            return {
              error: `Job ${application.jobId} not found`,
            };
          }

          const latestResume = await this.resumesRepository.findLatest();
          if (!latestResume) {
            return { error: 'Base resume not found' };
          }

          return {
            jobDescription: job.description ?? '',
            requirements: job.requirements ?? '',
            baseResumeContent: latestResume.content,
          };
        } catch (error) {
          return { error: error instanceof Error ? error.message : String(error) };
        }
      })
      .addNode('analyzeSkills', async (state) => {
        if (state.error) {
          return { error: state.error };
        }

        try {
          const skillsAnalysis = await this.openAIService.generate(
            'Identify the key skills and experience needed for this job.',
            `Job description:\n${state.jobDescription}\n\nRequirements:\n${state.requirements}`,
          );

          return { skillsAnalysis };
        } catch (error) {
          return { error: error instanceof Error ? error.message : String(error) };
        }
      })
      .addNode('retrieveContext', async (state) => {
        if (state.error) {
          return { error: state.error };
        }

        try {
          const results = await this.ragService.similaritySearch(
            QDRANT_COLLECTIONS.resumes,
            `${state.jobDescription}\n${state.requirements}`,
          );

          return {
            retrievedContext: results
              .map((document: Document) => document.pageContent)
              .join('\n\n'),
          };
        } catch (error) {
          return { error: error instanceof Error ? error.message : String(error) };
        }
      })
      .addNode('adaptResume', async (state) => {
        if (state.error) {
          return { error: state.error };
        }

        try {
          const adaptedResumeContent = await this.openAIService.generate(
            'Adapt the resume to match the job requirements, highlighting relevant skills and experience.',
            `Base resume:\n${state.baseResumeContent}\n\nSkills analysis:\n${state.skillsAnalysis}\n\nJob description:\n${state.jobDescription}\n\nRequirements:\n${state.requirements}\n\nRelevant saved resume context:\n${state.retrievedContext}`,
          );

          return { adaptedResumeContent };
        } catch (error) {
          return { error: error instanceof Error ? error.message : String(error) };
        }
      })
      .addNode('saveAdaptedResume', async (state) => {
        if (state.error) {
          return { error: state.error };
        }

        try {
          if (!state.adaptedResumeContent) {
            return { error: 'Adapted resume content is empty' };
          }

          const savedResume = await this.resumesRepository.save({
            content: state.adaptedResumeContent,
            isBase: false,
          });

          await this.applicationsRepository.updateResume(
            state.applicationId,
            savedResume.id,
          );

          return {};
        } catch (error) {
          return { error: error instanceof Error ? error.message : String(error) };
        }
      })
      .addNode('handleError', async (state) => {
        if (!state.error) {
          return {};
        }

        await this.applicationsRepository.updateStatus(
          state.applicationId,
          ApplicationStatus.DRAFT,
        );

        return { error: state.error };
      })
      .addEdge(START, 'loadData')
      .addEdge('loadData', 'analyzeSkills')
      .addEdge('analyzeSkills', 'retrieveContext')
      .addEdge('retrieveContext', 'adaptResume')
      .addEdge('adaptResume', 'saveAdaptedResume')
      .addEdge('saveAdaptedResume', 'handleError')
      .addEdge('handleError', END);

    return graph.compile({ checkpointer: this.checkpointer || false });
  }
}
