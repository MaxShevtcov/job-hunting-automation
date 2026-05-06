import { Logger } from '@nestjs/common';
import { Document } from '@langchain/core/documents';
import { QdrantVectorStore } from '@langchain/community/vectorstores/qdrant';
import { RecursiveCharacterTextSplitter } from 'langchain/text_splitter';
import { RagService } from './rag.service';
import { QDRANT_COLLECTIONS } from './qdrant.constants';

jest.mock('@langchain/community/vectorstores/qdrant', () => ({
  QdrantVectorStore: {
    fromExistingCollection: jest.fn(),
  },
}));

jest.mock('langchain/text_splitter', () => ({
  RecursiveCharacterTextSplitter: jest.fn(),
}));

describe('RagService', () => {
  const embeddingsMock = {};
  const openAIServiceMock = {
    getEmbeddings: jest.fn().mockReturnValue(embeddingsMock),
  } as unknown as any;
  const config = { url: 'http://qdrant', apiKey: 'api-key' } as const;

  const fromExistingCollectionMock =
    (QdrantVectorStore as unknown as { fromExistingCollection: jest.Mock }).fromExistingCollection;
  const splitTextMock = jest.fn();
  const addDocumentsMock = jest.fn();
  const similaritySearchMock = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    splitTextMock.mockResolvedValue(['first chunk', 'second chunk']);
    (RecursiveCharacterTextSplitter as unknown as jest.Mock).mockImplementation(() => ({
      splitText: splitTextMock,
    }));

    addDocumentsMock.mockResolvedValue(undefined);
    similaritySearchMock.mockResolvedValue([
      new Document({ pageContent: 'hit', metadata: { score: 0.9 } }),
    ]);

    fromExistingCollectionMock.mockResolvedValue({
      addDocuments: addDocumentsMock,
      similaritySearch: similaritySearchMock,
    });
  });

  it('should chunk text and upsert documents with predictable ids', async () => {
    const service = new RagService(openAIServiceMock, config as any);

    await service.embedAndUpsert(QDRANT_COLLECTIONS.jobs, 'hello world', { source: 'test' });

    expect(RecursiveCharacterTextSplitter).toHaveBeenCalledWith({
      chunkSize: 500,
      chunkOverlap: 50,
    });
    expect(splitTextMock).toHaveBeenCalledWith('hello world');
    expect(fromExistingCollectionMock).toHaveBeenCalledWith(embeddingsMock, {
      url: 'http://qdrant',
      apiKey: 'api-key',
      collectionName: QDRANT_COLLECTIONS.jobs,
    });
    expect(addDocumentsMock).toHaveBeenCalledWith([
      expect.objectContaining({
        id: 'jobs-0',
        pageContent: 'first chunk',
        metadata: expect.objectContaining({
          source: 'test',
          collection: QDRANT_COLLECTIONS.jobs,
        }),
      }),
      expect.objectContaining({
        id: 'jobs-1',
        pageContent: 'second chunk',
        metadata: expect.objectContaining({
          source: 'test',
          collection: QDRANT_COLLECTIONS.jobs,
        }),
      }),
    ]);
  });

  it('should return [] and warn when similarity search fails', async () => {
    const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    fromExistingCollectionMock.mockRejectedValue(new Error('qdrant failure'));

    const service = new RagService(openAIServiceMock, config as any);
    const result = await service.similaritySearch(QDRANT_COLLECTIONS.resumes, 'query', 3);

    expect(result).toEqual([]);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('Failed to perform similarity search for collection'),
    );
  });
});
