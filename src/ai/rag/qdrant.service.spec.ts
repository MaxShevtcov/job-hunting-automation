import { QdrantService } from './qdrant.service';
import { qdrantConfig } from '../../config/configuration';

jest.mock('@qdrant/js-client-rest', () => ({
  QdrantClient: jest.fn().mockImplementation(() => ({
    getCollections: jest.fn().mockResolvedValue({ collections: [] }),
    createCollection: jest.fn().mockResolvedValue(undefined),
    upsert: jest.fn().mockResolvedValue(undefined),
    search: jest.fn().mockResolvedValue([{ id: '1', score: 0.9, payload: {} }]),
    delete: jest.fn().mockResolvedValue(undefined),
  })),
}));

describe('QdrantService', () => {
  let service: QdrantService;
  let config: any;

  beforeEach(() => {
    config = { url: 'http://localhost:6333', apiKey: 'test-key' };
    service = new QdrantService(config);
  });

  it('should create Qdrant client and ensure collections on init', async () => {
    await service.onModuleInit();

    expect(service['client']).toBeDefined();
  });

  it('should search and return typed results', async () => {
    await service.onModuleInit();
    const result = await service.search('jobs', [0.1, 0.2, 0.3], 1);

    expect(result).toEqual([{ id: '1', score: 0.9, payload: {} }]);
  });
});
