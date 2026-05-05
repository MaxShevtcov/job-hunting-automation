import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { QdrantClient } from '@qdrant/js-client-rest';
import { qdrantConfig } from '../../config/configuration';
import { EMBEDDING_DIMENSIONS, QDRANT_COLLECTIONS, QdrantCollection } from './qdrant.constants';

@Injectable()
export class QdrantService implements OnModuleInit {
  private readonly logger = new Logger(QdrantService.name);
  private client: QdrantClient;

  constructor(@Inject(qdrantConfig.KEY) private readonly config: ConfigType<typeof qdrantConfig>) {}

  async onModuleInit(): Promise<void> {
    this.client = new QdrantClient({ url: this.config.url, apiKey: this.config.apiKey || undefined });
    await this.ensureCollections();
  }

  private async ensureCollections(): Promise<void> {
    try {
      const existing = await this.client.getCollections();
      const names = existing.collections.map((collection) => collection.name);

      for (const name of Object.values(QDRANT_COLLECTIONS)) {
        if (!names.includes(name)) {
          await this.client.createCollection(name, {
            vectors: { size: EMBEDDING_DIMENSIONS, distance: 'Cosine' },
          });
          this.logger.log(`Qdrant collection "${name}" created`);
        }
      }
    } catch (error) {
      this.logger.warn('Failed to ensure Qdrant collections on startup. RAG functionality may be unavailable.');
    }
  }

  async upsert(collection: QdrantCollection, id: string, vector: number[], payload: Record<string, unknown>): Promise<void> {
    await this.client.upsert(collection, {
      wait: true,
      points: [{ id, vector, payload }],
    });
  }

  async search(
    collection: QdrantCollection,
    vector: number[],
    limit = 5,
    filter?: Record<string, unknown>,
  ): Promise<Array<{ id: string; score: number; payload: Record<string, unknown> }>> {
    const results = await this.client.search(collection, {
      vector,
      limit,
      filter,
      with_payload: true,
    });

    return results.map((result) => ({
      id: String(result.id),
      score: result.score,
      payload: result.payload as Record<string, unknown>,
    }));
  }

  async delete(collection: QdrantCollection, id: string): Promise<void> {
    await this.client.delete(collection, { wait: true, points: [id] });
  }
}
