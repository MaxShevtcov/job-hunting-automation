import { Test, TestingModule } from '@nestjs/testing';
import { CommunicationService } from './communication.service';
import { CommunicationGraph } from '../ai/langgraph/graphs/communication.graph';
import { GramjsService } from './gramjs.service';
import { ApplicationsRepository } from '../applications/applications.repository';
import { CorrespondenceRepository } from '../applications/correspondence.repository';
import { CorrespondenceDirection } from '../applications/enums/correspondence-direction.enum';
import { CorrespondencePlatform } from '../applications/enums/correspondence-platform.enum';
import { ApplicationStatus } from '../applications/enums/application-status.enum';
import { EventEmitter2 } from '@nestjs/event-emitter';

describe('CommunicationService', () => {
  let service: CommunicationService;
  let eventEmitter: EventEmitter2;
  const communicationGraphMock = {
    start: jest.fn(),
    resume: jest.fn(),
  };
  const gramjsServiceMock = {
    sendMessage: jest.fn(),
    getUnreadFromUsers: jest.fn(),
  };
  const applicationsRepositoryMock = {
    findWithRelations: jest.fn(),
    findByHrContactUsernames: jest.fn(),
    updateDraft: jest.fn(),
    updateStatus: jest.fn(),
  };
  const correspondenceRepositoryMock = {
    create: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CommunicationService,
        { provide: CommunicationGraph, useValue: communicationGraphMock },
        { provide: GramjsService, useValue: gramjsServiceMock },
        { provide: ApplicationsRepository, useValue: applicationsRepositoryMock },
        { provide: CorrespondenceRepository, useValue: correspondenceRepositoryMock },
        { provide: EventEmitter2, useValue: new EventEmitter2() },
      ],
    }).compile();

    service = module.get<CommunicationService>(CommunicationService);
    eventEmitter = module.get<EventEmitter2>(EventEmitter2);
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should emit draft ready after initiating communication', async () => {
    const applicationId = 'app-1';
    const application = {
      id: applicationId,
      job: { title: 'Backend', company: 'Acme' },
      messageDraft: 'draft',
    };
    applicationsRepositoryMock.findWithRelations.mockResolvedValue(application);
    communicationGraphMock.start.mockResolvedValue({ draft: 'Hello HR' });

    const emitSpy = jest.spyOn(eventEmitter, 'emit');

    await service.initiateCommunication(applicationId);

    expect(applicationsRepositoryMock.updateDraft).toHaveBeenCalledWith(applicationId, 'Hello HR');
    expect(emitSpy).toHaveBeenCalledWith('communication.draftReady', {
      applicationId,
      draft: 'Hello HR',
      roleName: 'Backend',
      companyName: 'Acme',
    });
  });

  it('should approve and send message to HR', async () => {
    const applicationId = 'app-2';
    const application = {
      id: applicationId,
      messageDraft: 'Draft text',
      hrContact: { telegramUsername: '@hr_user' },
    };
    applicationsRepositoryMock.findWithRelations.mockResolvedValue(application);
    communicationGraphMock.resume.mockResolvedValue(undefined);

    await service.approveAndSend(applicationId, 'Approved text');

    expect(communicationGraphMock.resume).toHaveBeenCalledWith(applicationId, 'Approved text');
    expect(gramjsServiceMock.sendMessage).toHaveBeenCalledWith('@hr_user', 'Approved text');
    expect(correspondenceRepositoryMock.create).toHaveBeenCalledWith({
      applicationId,
      direction: CorrespondenceDirection.OUT,
      content: 'Approved text',
      platform: CorrespondencePlatform.TELEGRAM,
    });
    expect(applicationsRepositoryMock.updateStatus).toHaveBeenCalledWith(applicationId, ApplicationStatus.APPLIED);
  });

  it('should reject application by updating status to DRAFT', async () => {
    await service.reject('app-3');

    expect(applicationsRepositoryMock.updateStatus).toHaveBeenCalledWith('app-3', ApplicationStatus.DRAFT);
  });

  it('should handle communication approve event and send message', async () => {
    const applicationId = 'app-4';
    const application = {
      id: applicationId,
      messageDraft: 'Draft text',
      hrContact: { telegramUsername: '@hr_user' },
    };
    applicationsRepositoryMock.findWithRelations.mockResolvedValue(application);

    await service.handleCommunicationApprove({
      applicationId,
      approvedText: 'Approved text',
    });

    expect(communicationGraphMock.resume).toHaveBeenCalledWith(applicationId, 'Approved text');
    expect(gramjsServiceMock.sendMessage).toHaveBeenCalledWith('@hr_user', 'Approved text');
    expect(correspondenceRepositoryMock.create).toHaveBeenCalledWith({
      applicationId,
      direction: CorrespondenceDirection.OUT,
      content: 'Approved text',
      platform: CorrespondencePlatform.TELEGRAM,
    });
    expect(applicationsRepositoryMock.updateStatus).toHaveBeenCalledWith(applicationId, ApplicationStatus.APPLIED);
  });

  it('should handle communication reject event without throwing', async () => {
    await expect(service.handleCommunicationReject({ applicationId: 'app-5' })).resolves.toBeUndefined();

    expect(applicationsRepositoryMock.updateStatus).toHaveBeenCalledWith('app-5', ApplicationStatus.DRAFT);
  });

  it('should swallow exceptions in communication approve event handler', async () => {
    applicationsRepositoryMock.findWithRelations.mockRejectedValue(new Error('database failure'));

    await expect(
      service.handleCommunicationApprove({ applicationId: 'app-6', approvedText: 'test' }),
    ).resolves.toBeUndefined();

    expect(applicationsRepositoryMock.updateStatus).not.toHaveBeenCalledWith('app-6', ApplicationStatus.APPLIED);
  });

  it('should create correspondence records for unread HR messages', async () => {
    applicationsRepositoryMock.findByHrContactUsernames.mockResolvedValue([
      {
        id: 'app-1',
        hrContact: { telegramUsername: '@hr_user' },
      },
    ]);
    gramjsServiceMock.getUnreadFromUsers = jest.fn().mockResolvedValue([
      { username: '@hr_user', text: 'Hello', date: new Date() },
    ]);

    await service.checkInbox();

    expect(applicationsRepositoryMock.findByHrContactUsernames).toHaveBeenCalledWith([]);
    expect(correspondenceRepositoryMock.create).toHaveBeenCalledWith({
      applicationId: 'app-1',
      direction: CorrespondenceDirection.IN,
      content: 'Hello',
      platform: CorrespondencePlatform.TELEGRAM,
    });
    expect(applicationsRepositoryMock.updateStatus).toHaveBeenCalledWith('app-1', ApplicationStatus.REPLIED);
  });
});
