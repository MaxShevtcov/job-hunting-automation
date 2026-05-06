import { CommunicationProcessor } from './communication.processor';

describe('CommunicationProcessor', () => {
  let processor: CommunicationProcessor;
  let communicationService: { initiateCommunication: jest.Mock; checkInbox: jest.Mock };

  beforeEach(() => {
    communicationService = {
      initiateCommunication: jest.fn().mockResolvedValue(undefined),
      checkInbox: jest.fn().mockResolvedValue(undefined),
    };
    processor = new CommunicationProcessor(communicationService as any, { add: jest.fn() } as any);
  });

  it('should process send-message jobs', async () => {
    const job = { name: 'send-message', data: { applicationId: 'app-1' }, updateProgress: jest.fn() } as any;

    await processor.process(job);

    expect(communicationService.initiateCommunication).toHaveBeenCalledWith('app-1');
  });

  it('should process check-inbox jobs', async () => {
    const job = { name: 'check-inbox', data: {}, updateProgress: jest.fn() } as any;

    await processor.process(job);

    expect(communicationService.checkInbox).toHaveBeenCalled();
  });

  it('should warn on unknown job names', async () => {
    const loggerWarn = jest.spyOn((processor as any).logger, 'warn');
    const job = { name: 'unknown', data: {}, updateProgress: jest.fn() } as any;

    await processor.process(job);

    expect(loggerWarn).toHaveBeenCalledWith('Unknown communication job name: unknown');
  });
});
