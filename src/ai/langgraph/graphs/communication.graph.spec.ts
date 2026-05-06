import { ApplicationStatus } from '../../../applications/enums/application-status.enum';
import { MemorySaver } from '@langchain/langgraph-checkpoint';
import { CommunicationGraph } from './communication.graph';

describe('CommunicationGraph', () => {
  const openAIServiceMock = {
    generate: jest.fn(),
  };

  const ragServiceMock = {
    similaritySearch: jest.fn(),
  };

  const applicationsRepositoryMock = {
    findWithRelations: jest.fn(),
    updateDraft: jest.fn(),
    updateStatus: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should interrupt on start and return draft', async () => {
    const applicationId = 'application-1';
    const application = {
      id: applicationId,
      job: {
        title: 'Product Manager',
        company: 'Acme Corp',
        description: 'Manage product delivery and stakeholder communication.',
      },
      resume: {
        content: 'Strong product management and communication skills.',
      },
    };

    applicationsRepositoryMock.findWithRelations.mockResolvedValue(application);
    ragServiceMock.similaritySearch.mockResolvedValue([{ pageContent: 'Past message context' }]);
    openAIServiceMock.generate.mockResolvedValue('Draft communication message');

    const graph = new CommunicationGraph(
      openAIServiceMock as any,
      ragServiceMock as any,
      applicationsRepositoryMock as any,
      new MemorySaver() as any,
    );

    const result = await graph.start(applicationId);

    expect(result).toEqual({ draft: 'Draft communication message' });
    expect(applicationsRepositoryMock.updateDraft).not.toHaveBeenCalled();
  });

  it('should resume and update application draft', async () => {
    const applicationId = 'application-2';
    const application = {
      id: applicationId,
      job: {
        title: 'Frontend Engineer',
        company: 'Beta LLC',
        description: 'Work on UI features and user-facing communication.',
      },
      resume: {
        content: 'Frontend experience with React and communication flows.',
      },
    };

    applicationsRepositoryMock.findWithRelations.mockResolvedValue(application);
    ragServiceMock.similaritySearch.mockResolvedValue([{ pageContent: 'Existing thread history' }]);
    openAIServiceMock.generate.mockResolvedValue('Draft message');
    applicationsRepositoryMock.updateDraft.mockResolvedValue({});

    const graph = new CommunicationGraph(
      openAIServiceMock as any,
      ragServiceMock as any,
      applicationsRepositoryMock as any,
      new MemorySaver() as any,
    );

    const startResult = await graph.start(applicationId);
    expect(startResult).toEqual({ draft: 'Draft message' });

    const approvedText = 'Approved and sent message text';
    await graph.resume(applicationId, approvedText);

    expect(applicationsRepositoryMock.updateDraft).toHaveBeenCalledWith(
      applicationId,
      approvedText,
    );
    expect(applicationsRepositoryMock.updateStatus).not.toHaveBeenCalled();
  });

  it('should update status to DRAFT when application is missing', async () => {
    const applicationId = 'application-3';
    applicationsRepositoryMock.findWithRelations.mockResolvedValue(null);

    const graph = new CommunicationGraph(
      openAIServiceMock as any,
      ragServiceMock as any,
      applicationsRepositoryMock as any,
      new MemorySaver() as any,
    );

    const result = await graph.start(applicationId);

    expect(result).toEqual({ draft: '' });
    expect(applicationsRepositoryMock.updateStatus).toHaveBeenCalledWith(
      applicationId,
      ApplicationStatus.DRAFT,
    );
  });
});
