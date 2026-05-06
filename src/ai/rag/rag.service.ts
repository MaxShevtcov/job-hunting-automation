import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { Document } from '@langchain/core/documents';
import { QdrantVectorStore } from '@langchain/community/vectorstores/qdrant';
import { RecursiveCharacterTextSplitter } from 'langchain/text_splitter';
import { qdrantConfig } from '../../config/configuration';
import { OpenAIService } from '../llm/openai.service';
import { QDRANT_COLLECTIONS, QdrantCollection } from './qdrant.constants';

@Injectable()
export class RagService {
  private readonly logger = new Logger(RagService.name);

  constructor(
    private readonly openAIService: OpenAIService,
    @Inject(qdrantConfig.KEY)
    private readonly config: ConfigType<typeof qdrantConfig>,
  ) {}

  async embedAndUpsert(
    collection: QdrantCollection,
    text: string,
    metadata: Record<string, unknown> = {},
  ): Promise<void> {
    const splitter = new RecursiveCharacterTextSplitter({
      chunkSize: 500,
      chunkOverlap: 50,
    });

    const chunks = await splitter.splitText(text);
    const docs = chunks.map((chunk, index) =>
      new Document({
        pageContent: chunk,
        metadata: {
          ...metadata,
          collection,
        },
        id: this.buildDocumentId(collection, index),
      }),
    );

    const store = await this.createVectorStore(collection);
    await store.addDocuments(docs);
  }

  async similaritySearch(collection: QdrantCollection, query: string, limit = 5): Promise<Document[]> {
    try {
      const store = await this.createVectorStore(collection);
      return store.similaritySearch(query, limit);
    } catch (error) {
      this.logger.warn(
        `Failed to perform similarity search for collection "${collection}".`,
      );
      return [];
    }
  }

  private buildDocumentId(collection: QdrantCollection, index: number): string {
    return `${collection}-${index}`;
  }

  private async createVectorStore(collection: QdrantCollection): Promise<QdrantVectorStore> {
    return QdrantVectorStore.fromExistingCollection(this.openAIService.getEmbeddings(), {
      url: this.config.url,
      apiKey: this.config.apiKey,
      collectionName: collection,
    });
  }
}
