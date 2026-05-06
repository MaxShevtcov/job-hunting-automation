import { Queue } from 'bullmq';
import { ApplicationsService } from './applications.service';
import { ApplicationsRepository } from './applications.repository';
import { JobsRepository } from '../jobs/jobs.repository';
import { ResumesRepository } from '../resumes/resumes.repository';
import { JobStatus } from '../jobs/enums/job-status.enum';
import { ApplicationStatus } from './enums/application-status.enum';

describe('ApplicationsService', () => {
  let service: ApplicationsService;
  const applicationsRepositoryMock = {
    create: jest.fn(),
  };
  const jobsRepositoryMock = {
    findByStatus: jest.fn(),
    updateStatus: jest.fn(),
  };
  const resumesRepositoryMock = {
    findLatest: jest.fn(),
  };
  const aiQueueMock = {
    add: jest.fn(),
  };
  const communicationQueueMock = {
    add: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ApplicationsService(
      applicationsRepositoryMock as unknown as ApplicationsRepository,
      jobsRepositoryMock as unknown as JobsRepository,
      resumesRepositoryMock as unknown as ResumesRepository,
      aiQueueMock as unknown as Queue,
      communicationQueueMock as unknown as Queue,
    );
  });

  it('handleJobFound with NEW jobs enqueues adapt-resume and updates jobs', async () => {
    jobsRepositoryMock.findByStatus.mockResolvedValue([
      { id: 'job-1' },
      { id: 'job-2' },
    ]);
    resumesRepositoryMock.findLatest.mockResolvedValue({ id: 'resume-1' });
    applicationsRepositoryMock.create.mockImplementation(async (data) => ({ id: `app-${data.jobId}`, ...data }));

    await service.handleJobFound({ source: 'hh', count: 2 });

    expect(jobsRepositoryMock.findByStatus).toHaveBeenCalledWith(JobStatus.NEW);
    expect(applicationsRepositoryMock.create).toHaveBeenCalledTimes(2);
    expect(jobsRepositoryMock.updateStatus).toHaveBeenCalledWith('job-1', JobStatus.MATCHED);
    expect(jobsRepositoryMock.updateStatus).toHaveBeenCalledWith('job-2', JobStatus.MATCHED);
    expect(aiQueueMock.add).toHaveBeenCalledWith('adapt-resume', { applicationId: 'app-job-1' });
    expect(aiQueueMock.add).toHaveBeenCalledWith('adapt-resume', { applicationId: 'app-job-2' });
  });

  it('handleJobFound no jobs does nothing', async () => {
    jobsRepositoryMock.findByStatus.mockResolvedValue([]);

    await service.handleJobFound({ source: 'hh', count: 0 });

    expect(applicationsRepositoryMock.create).not.toHaveBeenCalled();
    expect(aiQueueMock.add).not.toHaveBeenCalled();
    expect(jobsRepositoryMock.updateStatus).not.toHaveBeenCalled();
  });

  it('handleJobFound errors do not throw', async () => {
    jobsRepositoryMock.findByStatus.mockRejectedValue(new Error('find failed'));

    await expect(service.handleJobFound({ source: 'hh', count: 1 })).resolves.toBeUndefined();

    expect(applicationsRepositoryMock.create).not.toHaveBeenCalled();
    expect(aiQueueMock.add).not.toHaveBeenCalled();
  });

  it('handleApplicationReady enqueues send-message', async () => {
    await service.handleApplicationReady({ applicationId: 'app-3' });

    expect(communicationQueueMock.add).toHaveBeenCalledWith('send-message', { applicationId: 'app-3' });
  });

  it('handleApplicationReady errors do not throw', async () => {
    communicationQueueMock.add.mockRejectedValue(new Error('queue failed'));

    await expect(service.handleApplicationReady({ applicationId: 'app-4' })).resolves.toBeUndefined();
  });

  it('createFromJob uses ResumesRepository.findLatest and ApplicationsRepository.create', async () => {
    resumesRepositoryMock.findLatest.mockResolvedValue({ id: 'resume-current' });
    applicationsRepositoryMock.create.mockResolvedValue({ id: 'app-5', jobId: 'job-5' });

    const application = await service.createFromJob('job-5');

    expect(resumesRepositoryMock.findLatest).toHaveBeenCalled();
    expect(applicationsRepositoryMock.create).toHaveBeenCalledWith({
      jobId: 'job-5',
      resumeId: 'resume-current',
      status: ApplicationStatus.PENDING,
    });
    expect(application).toEqual({ id: 'app-5', jobId: 'job-5' });
  });
});
