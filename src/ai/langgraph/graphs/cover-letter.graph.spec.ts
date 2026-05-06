import { ApplicationStatus } from '../../../applications/enums/application-status.enum';
import { CoverLetterGraph } from './cover-letter.graph';

describe('CoverLetterGraph', () => {
  const openAIServiceMock = {
    generate: jest.fn(),
  };

  const ragServiceMock = {
    similaritySearch: jest.fn(),
  };

  const applicationsRepositoryMock = {
    findWithRelations: jest.fn(),
    updateCoverLetter: jest.fn(),
    updateStatus: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should generate cover letter and update application', async () => {
    const applicationId = 'application-1';
    const application = {
      id: applicationId,
      jobId: 'job-1',
      job: {
        title: 'Backend Engineer',
        company: 'Acme Corp',
        description: 'Build scalable backend systems.',
      },
      resume: {
        content: 'Experienced backend developer with TypeScript.',
      },
    };

    applicationsRepositoryMock.findWithRelations.mockResolvedValue(application);
    ragServiceMock.similaritySearch
      .mockResolvedValueOnce([{ pageContent: 'Relevant resume context' }])
      .mockResolvedValueOnce([{ pageContent: 'Prior correspondence context' }]);
    openAIServiceMock.generate
      .mockResolvedValueOnce('Job strengths and fit')
      .mockResolvedValueOnce('Initial cover letter draft')
      .mockResolvedValueOnce('Final cover letter content');
    applicationsRepositoryMock.updateCoverLetter.mockResolvedValue({});

    const graph = new CoverLetterGraph(
      openAIServiceMock as any,
      ragServiceMock as any,
      applicationsRepositoryMock as any,
      false as any,
    );

    const result = await graph.run(applicationId);

    expect(applicationsRepositoryMock.findWithRelations).toHaveBeenCalledWith(applicationId);
    expect(result.jobDescription).toEqual(application.job.description);
    expect(result.companyName).toEqual(application.job.company);
    expect(result.roleName).toEqual(application.job.title);
    expect(result.resumeContent).toEqual(application.resume.content);
    expect(result.retrievedContext).toContain('Relevant resume context');
    expect(result.retrievedContext).toContain('Prior correspondence context');
    expect(result.coverLetterDraft).toEqual('Initial cover letter draft');
    expect(result.coverLetter).toEqual('Final cover letter content');
    expect(applicationsRepositoryMock.updateCoverLetter).toHaveBeenCalledWith(
      applicationId,
      'Final cover letter content',
    );
    expect(applicationsRepositoryMock.updateStatus).not.toHaveBeenCalled();
  });

  it('should set draft status when application is not found', async () => {
    const applicationId = 'application-2';
    applicationsRepositoryMock.findWithRelations.mockResolvedValue(null);

    const graph = new CoverLetterGraph(
      openAIServiceMock as any,
      ragServiceMock as any,
      applicationsRepositoryMock as any,
      false as any,
    );

    const result = await graph.run(applicationId);

    expect(result.error).toContain(`Application ${applicationId} not found`);
    expect(applicationsRepositoryMock.updateStatus).toHaveBeenCalledWith(
      applicationId,
      ApplicationStatus.DRAFT,
    );
    expect(applicationsRepositoryMock.updateCoverLetter).not.toHaveBeenCalled();
  });
});
