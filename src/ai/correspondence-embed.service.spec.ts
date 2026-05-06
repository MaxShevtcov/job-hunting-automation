import { CorrespondenceEmbedService } from './correspondence-embed.service';
import { QDRANT_COLLECTIONS } from './rag/qdrant.constants';

describe('CorrespondenceEmbedService', () => {
  let service: CorrespondenceEmbedService;
  let ragService: { embedAndUpsert: jest.Mock };
  let correspondenceRepository: {
    findUnembedded: jest.Mock;
    markEmbedded: jest.Mock;
  };

  beforeEach(() => {
    ragService = { embedAndUpsert: jest.fn() };
    correspondenceRepository = {
      findUnembedded: jest.fn(),
      markEmbedded: jest.fn(),
    };

    service = new CorrespondenceEmbedService(
      ragService as any,
      correspondenceRepository as any,
    );
  });

  it('should embed pending correspondence items', async () => {
    const items = [
      {
        id: 'cor-1',
        applicationId: 'app-1',
        content: 'Hello from HR',
        direction: 'inbound',
        platform: 'telegram',
      },
      {
        id: 'cor-2',
        applicationId: 'app-2',
        content: 'Candidate replied',
        direction: 'outbound',
        platform: 'telegram',
      },
    ];
    correspondenceRepository.findUnembedded.mockResolvedValue(items);
    ragService.embedAndUpsert.mockResolvedValue(undefined);
    correspondenceRepository.markEmbedded.mockResolvedValue(undefined);

    await service.embedPending();

    expect(ragService.embedAndUpsert).toHaveBeenCalledTimes(2);
    expect(ragService.embedAndUpsert).toHaveBeenNthCalledWith(
      1,
      QDRANT_COLLECTIONS.correspondence,
      'Hello from HR',
      {
        correspondenceId: 'cor-1',
        applicationId: 'app-1',
        direction: 'inbound',
        platform: 'telegram',
      },
    );
    expect(ragService.embedAndUpsert).toHaveBeenNthCalledWith(
      2,
      QDRANT_COLLECTIONS.correspondence,
      'Candidate replied',
      {
        correspondenceId: 'cor-2',
        applicationId: 'app-2',
        direction: 'outbound',
        platform: 'telegram',
      },
    );
    expect(correspondenceRepository.markEmbedded).toHaveBeenCalledTimes(2);
    expect(correspondenceRepository.markEmbedded).toHaveBeenCalledWith('cor-1');
    expect(correspondenceRepository.markEmbedded).toHaveBeenCalledWith('cor-2');
  });

  it('should continue processing remaining items after one failed embed', async () => {
    const items = [
      {
        id: 'cor-1',
        applicationId: 'app-1',
        content: 'First message',
        direction: 'inbound',
        platform: 'telegram',
      },
      {
        id: 'cor-2',
        applicationId: 'app-2',
        content: 'Second message',
        direction: 'outbound',
        platform: 'telegram',
      },
    ];
    correspondenceRepository.findUnembedded.mockResolvedValue(items);
    ragService.embedAndUpsert
      .mockRejectedValueOnce(new Error('Qdrant unavailable'))
      .mockResolvedValueOnce(undefined);
    correspondenceRepository.markEmbedded.mockResolvedValue(undefined);
    const loggerWarnSpy = jest.spyOn((service as any).logger, 'warn');

    await service.embedPending();

    expect(ragService.embedAndUpsert).toHaveBeenCalledTimes(2);
    expect(correspondenceRepository.markEmbedded).toHaveBeenCalledTimes(1);
    expect(correspondenceRepository.markEmbedded).toHaveBeenCalledWith('cor-2');
    expect(loggerWarnSpy).toHaveBeenCalledWith(
      expect.stringContaining('Failed to embed correspondence cor-1:'),
    );
  });

  it('should do nothing when there are no pending correspondence items', async () => {
    correspondenceRepository.findUnembedded.mockResolvedValue([]);

    await service.embedPending();

    expect(ragService.embedAndUpsert).not.toHaveBeenCalled();
    expect(correspondenceRepository.markEmbedded).not.toHaveBeenCalled();
  });
});
