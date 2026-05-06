import { ApplicationStatus } from '../../../applications/enums/application-status.enum';
import { ApplicationsRepository } from '../../../applications/applications.repository';
import { JobsRepository } from '../../../jobs/jobs.repository';
import { ResumesRepository } from '../../../resumes/resumes.repository';
import { ResumeAdaptationGraph } from './resume-adaptation.graph';

describe('ResumeAdaptationGraph', () => {
  const openAIServiceMock = {
    generate: jest.fn(),
  };

  const ragServiceMock = {
    similaritySearch: jest.fn(),
  };

  const applicationsRepositoryMock = {
    findById: jest.fn(),
    updateStatus: jest.fn(),
    updateResume: jest.fn(),
  };

  const jobsRepositoryMock = {
    findById: jest.fn(),
  };

  const resumesRepositoryMock = {
    findLatest: jest.fn(),
    save: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should adapt resume and update application with new resume id', async () => {
    const applicationId = 'application-1';
    const application = { id: applicationId, jobId: 'job-1' };
    const job = {
      id: 'job-1',
      description: 'We need a backend engineer.',
      requirements: 'Node.js, TypeScript, SQL',
    };
    const latestResume = { id: 'resume-1', content: 'Existing resume content' };
    const savedResume = { id: 'resume-2', content: 'Adapted resume content' };

    applicationsRepositoryMock.findById.mockResolvedValue(application);
    jobsRepositoryMock.findById.mockResolvedValue(job);
    resumesRepositoryMock.findLatest.mockResolvedValue(latestResume);
    openAIServiceMock.generate
      .mockResolvedValueOnce('Skills: Node.js, SQL')
      .mockResolvedValueOnce('Adapted resume content');
    ragServiceMock.similaritySearch.mockResolvedValueOnce([
      { pageContent: 'Helpful context' },
    ]);
    resumesRepositoryMock.save.mockResolvedValue(savedResume);
    applicationsRepositoryMock.updateResume.mockResolvedValue({});

    const graph = new ResumeAdaptationGraph(
      openAIServiceMock as any,
      ragServiceMock as any,
      applicationsRepositoryMock as any,
      jobsRepositoryMock as any,
      resumesRepositoryMock as any,
      false as any,
    );

    const result = await graph.run(applicationId);

    expect(result.applicationId).toEqual(applicationId);
    expect(result.jobDescription).toEqual(job.description);
    expect(result.requirements).toEqual(job.requirements);
    expect(result.baseResumeContent).toEqual(latestResume.content);
    expect(result.skillsAnalysis).toEqual('Skills: Node.js, SQL');
    expect(result.retrievedContext).toEqual('Helpful context');
    expect(result.adaptedResumeContent).toEqual('Adapted resume content');
    expect(result.error).toBeUndefined();
    expect(applicationsRepositoryMock.updateResume).toHaveBeenCalledWith(
      applicationId,
      savedResume.id,
    );
    expect(applicationsRepositoryMock.updateStatus).not.toHaveBeenCalled();
  });

  it('should set draft status when loadData fails', async () => {
    const applicationId = 'application-2';
    applicationsRepositoryMock.findById.mockResolvedValue(null);

    const graph = new ResumeAdaptationGraph(
      openAIServiceMock as any,
      ragServiceMock as any,
      applicationsRepositoryMock as any,
      jobsRepositoryMock as any,
      resumesRepositoryMock as any,
      false as any,
    );

    const result = await graph.run(applicationId);

    expect(result.error).toContain(`Application ${applicationId} not found`);
    expect(applicationsRepositoryMock.updateStatus).toHaveBeenCalledWith(
      applicationId,
      ApplicationStatus.DRAFT,
    );
    expect(applicationsRepositoryMock.updateResume).not.toHaveBeenCalled();
  });
});
