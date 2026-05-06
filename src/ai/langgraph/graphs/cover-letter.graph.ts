import { Inject, Injectable } from '@nestjs/common';
import { Annotation, StateGraph, START, END } from '@langchain/langgraph';
import { Document } from '@langchain/core/documents';
import { PostgresSaver } from '@langchain/langgraph-checkpoint-postgres';
import { ApplicationStatus } from '../../../applications/enums/application-status.enum';
import { ApplicationsRepository } from '../../../applications/applications.repository';
import { OpenAIService } from '../../llm/openai.service';
import { RagService } from '../../rag/rag.service';
import { CHECKPOINTER_TOKEN } from '../checkpointer.provider';
import { QDRANT_COLLECTIONS } from '../../rag/qdrant.constants';

const CoverLetterState = Annotation.Root({
  applicationId: Annotation<string>(),
  jobDescription: Annotation<string>(),
  companyName: Annotation<string>(),
  roleName: Annotation<string>(),
  resumeContent: Annotation<string>(),
  retrievedContext: Annotation<string>(),
  coverLetterDraft: Annotation<string>(),
  coverLetter: Annotation<string>(),
  error: Annotation<string>(),
});

@Injectable()
export class CoverLetterGraph {
  private readonly graph = this.buildGraph();

  constructor(
    private readonly openAIService: OpenAIService,
    private readonly ragService: RagService,
    private readonly applicationsRepository: ApplicationsRepository,
    @Inject(CHECKPOINTER_TOKEN)
    private readonly checkpointer: PostgresSaver | false,
  ) {}

  async run(applicationId: string) {
    return this.graph.invoke({ applicationId });
  }

  private buildGraph() {
    const graph = new StateGraph(CoverLetterState)
      .addNode('loadData', async (state) => {
        try {
          if (!state.applicationId) {
            return { error: 'Application id is required' };
          }

          const application = await this.applicationsRepository.findWithRelations(
            state.applicationId,
          );

          if (!application) {
            return {
              error: `Application ${state.applicationId} not found`,
            };
          }

          return {
            jobDescription: application.job?.description ?? '',
            companyName: application.job?.company ?? '',
            roleName: application.job?.title ?? '',
            resumeContent: application.resume?.content ?? '',
          };
        } catch (error) {
          return { error: error instanceof Error ? error.message : String(error) };
        }
      })
      .addNode('analyzeJob', async (state) => {
        if (state.error) {
          return { error: state.error };
        }

        try {
          const jobAnalysis = await this.openAIService.generate(
            'Summarize the job opportunity and explain which strengths should be highlighted in a cover letter.',
            `Role: ${state.roleName}
Company: ${state.companyName}
Description:
${state.jobDescription}`,
          );

          return { coverLetterDraft: jobAnalysis };
        } catch (error) {
          return { error: error instanceof Error ? error.message : String(error) };
        }
      })
      .addNode('retrieveContext', async (state) => {
        if (state.error) {
          return { error: state.error };
        }

        try {
          const query = `Role: ${state.roleName}\nCompany: ${state.companyName}\nDescription:\n${state.jobDescription}\nResume:\n${state.resumeContent}`;

          const [resumeResults, correspondenceResults] = await Promise.all([
            this.ragService.similaritySearch(QDRANT_COLLECTIONS.resumes, query),
            this.ragService.similaritySearch(QDRANT_COLLECTIONS.correspondence, query),
          ]);

          return {
            retrievedContext: [resumeResults, correspondenceResults]
              .flat()
              .map((document: Document) => document.pageContent)
              .join('\n\n'),
          };
        } catch (error) {
          return { error: error instanceof Error ? error.message : String(error) };
        }
      })
      .addNode('draftCoverLetter', async (state) => {
        if (state.error) {
          return { error: state.error };
        }

        try {
          const draft = await this.openAIService.generate(
            'Create an initial cover letter draft for the target role and company.',
            `Role: ${state.roleName}
Company: ${state.companyName}
Description:
${state.jobDescription}

Resume:
${state.resumeContent}

Relevant context:
${state.retrievedContext}`,
          );

          return { coverLetterDraft: draft };
        } catch (error) {
          return { error: error instanceof Error ? error.message : String(error) };
        }
      })
      .addNode('refineCoverLetter', async (state) => {
        if (state.error) {
          return { error: state.error };
        }

        try {
          const coverLetter = await this.openAIService.generate(
            'Refine the cover letter to be concise, professional, and tailored to the company and role.',
            `Draft:
${state.coverLetterDraft}

Role: ${state.roleName}
Company: ${state.companyName}
Description:
${state.jobDescription}

Resume:
${state.resumeContent}

Context:
${state.retrievedContext}`,
          );

          return { coverLetter };
        } catch (error) {
          return { error: error instanceof Error ? error.message : String(error) };
        }
      })
      .addNode('saveCoverLetter', async (state) => {
        if (state.error) {
          return { error: state.error };
        }

        try {
          if (!state.coverLetter) {
            return { error: 'Cover letter is empty' };
          }

          await this.applicationsRepository.updateCoverLetter(
            state.applicationId,
            state.coverLetter,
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
      .addEdge('loadData', 'analyzeJob')
      .addEdge('analyzeJob', 'retrieveContext')
      .addEdge('retrieveContext', 'draftCoverLetter')
      .addEdge('draftCoverLetter', 'refineCoverLetter')
      .addEdge('refineCoverLetter', 'saveCoverLetter')
      .addEdge('saveCoverLetter', 'handleError')
      .addEdge('handleError', END);

    return graph.compile({ checkpointer: this.checkpointer || false });
  }
}
