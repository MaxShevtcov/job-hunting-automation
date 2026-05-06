import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { QDRANT_COLLECTIONS } from './rag/qdrant.constants';
import { RagService } from './rag/rag.service';
import { CorrespondenceRepository } from '../applications/correspondence.repository';

@Injectable()
export class CorrespondenceEmbedService {
  private readonly logger = new Logger(CorrespondenceEmbedService.name);

  constructor(
    private readonly ragService: RagService,
    private readonly correspondenceRepository: CorrespondenceRepository,
  ) {}

  @Cron('*/15 * * * *')
  async embedPending(): Promise<void> {
    const correspondences = await this.correspondenceRepository.findUnembedded();

    for (const correspondence of correspondences) {
      try {
        await this.ragService.embedAndUpsert(
          QDRANT_COLLECTIONS.correspondence,
          correspondence.content,
          {
            correspondenceId: correspondence.id,
            applicationId: correspondence.applicationId,
            direction: correspondence.direction,
            platform: correspondence.platform,
          },
        );

        await this.correspondenceRepository.markEmbedded(correspondence.id);
      } catch (error) {
        this.logger.warn(
          `Failed to embed correspondence ${correspondence.id}: ${error?.message ?? error}`,
        );
      }
    }
  }
}
