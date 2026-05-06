import { Inject, Injectable } from '@nestjs/common';
import {
  Annotation,
  Command,
  END,
  StateGraph,
  START,
  interrupt,
} from '@langchain/langgraph';
import { Document } from '@langchain/core/documents';
import { PostgresSaver } from '@langchain/langgraph-checkpoint-postgres';
import { ApplicationStatus } from '../../../applications/enums/application-status.enum';
import { ApplicationsRepository } from '../../../applications/applications.repository';
import { OpenAIService } from '../../llm/openai.service';
import { RagService } from '../../rag/rag.service';
import { CHECKPOINTER_TOKEN } from '../checkpointer.provider';
import { QDRANT_COLLECTIONS } from '../../rag/qdrant.constants';

const CommunicationState = Annotation.Root({
  applicationId: Annotation<string>(),
  jobDescription: Annotation<string>(),
  companyName: Annotation<string>(),
  roleName: Annotation<string>(),
  resumeContent: Annotation<string>(),
  retrievedContext: Annotation<string>(),
  draft: Annotation<string>(),
  approvedText: Annotation<string>(),
  error: Annotation<string>(),
});

@Injectable()
export class CommunicationGraph {
  private readonly graph = this.buildGraph();

  constructor(
    private readonly openAIService: OpenAIService,
    private readonly ragService: RagService,
    private readonly applicationsRepository: ApplicationsRepository,
    @Inject(CHECKPOINTER_TOKEN)
    private readonly checkpointer: PostgresSaver | false,
  ) {}

  async start(applicationId: string) {
    const stream = await this.graph.stream(
      { applicationId },
      { configurable: { thread_id: applicationId }, streamMode: ['tasks'] },
    );

    let draft = '';
    for await (const event of stream as AsyncIterable<[string, any]>) {
      if (!Array.isArray(event) || event[0] !== 'tasks') {
        continue;
      }

      const payload = event[1];
      const interrupts = payload?.interrupts;
      if (!Array.isArray(interrupts) || interrupts.length === 0) {
        continue;
      }

      const interruptValue = interrupts[0]?.value;
      if (interruptValue && typeof interruptValue === 'object' && 'draft' in interruptValue) {
        draft = String((interruptValue as any).draft ?? draft);
      }
    }

    return { draft };
  }

  async resume(applicationId: string, approvedText: string) {
    const stream = await this.graph.stream(
      new Command({ resume: approvedText }),
      { configurable: { thread_id: applicationId } },
    );

    for await (const _ of stream) {
      // consume stream until resume completes
    }
  }

  private buildGraph() {
    const graph = new StateGraph(CommunicationState)
      .addNode('loadContext', async (state) => {
        try {
          if (!state.applicationId) {
            return { error: 'Application id is required' };
          }

          const application = await this.applicationsRepository.findWithRelations(
            state.applicationId,
          );

          if (!application) {
            return { error: `Application ${state.applicationId} not found` };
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
      .addNode('retrieveContext', async (state) => {
        if (state.error) {
          return { error: state.error };
        }

        try {
          const query = `Role: ${state.roleName}\nCompany: ${state.companyName}\nDescription:\n${state.jobDescription}\nResume:\n${state.resumeContent}`;
          const results = await this.ragService.similaritySearch(
            QDRANT_COLLECTIONS.correspondence,
            query,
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
      .addNode('generateMessage', async (state) => {
        if (state.error) {
          return { error: state.error };
        }

        const draft = await this.openAIService.generate(
          'Create a professional follow-up or response message to the recruiter or HR contact.',
          `Company: ${state.companyName}
Role: ${state.roleName}
Description:
${state.jobDescription}

Resume:
${state.resumeContent}

Prior correspondence:
${state.retrievedContext}`,
        );

        const approvedText = await interrupt({ draft });
        return {
          draft,
          approvedText: String(approvedText ?? ''),
        };
      })
      .addNode('sendMessage', async (state) => {
        if (state.error) {
          return { error: state.error };
        }

        try {
          const message = state.approvedText || state.draft;

          if (!message) {
            return { error: 'No message available to send' };
          }

          await this.applicationsRepository.updateDraft(state.applicationId, message);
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
      .addEdge(START, 'loadContext')
      .addEdge('loadContext', 'retrieveContext')
      .addEdge('retrieveContext', 'generateMessage')
      .addEdge('generateMessage', 'sendMessage')
      .addEdge('sendMessage', 'handleError')
      .addEdge('handleError', END);

    return graph.compile({ checkpointer: this.checkpointer || false });
  }
}
