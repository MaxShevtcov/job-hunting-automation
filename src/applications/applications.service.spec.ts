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
    findAll: jest.fn(),
    findWithRelations: jest.fn(),
    findById: jest.fn(),
  };
  const jobsRepositoryMock = {
    findByStatus: jest.fn(),
    updateStatus: jest.fn(),
    findById: jest.fn(),
  };
  const resumesRepositoryMock = {
    findLatest: jest.fn(),
  };
  const eventEmitterMock = {
    emit: jest.fn(),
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
      eventEmitterMock as unknown as any,
      aiQueueMock as unknown as Queue,
      communicationQueueMock as unknown as Queue,
    );
  });

  it('handleJobFound with NEW jobs enqueues adapt-resume and updates jobs', async () => {
    jobsRepositoryMock.findByStatus.mockResolvedValue([
      { id: 'job-1' },
      { id: 'job-2' },
    ]);
    jobsRepositoryMock.findById.mockResolvedValueOnce({ id: 'job-1' }).mockResolvedValueOnce({ id: 'job-2' });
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

  it('findAll returns list of applications', async () => {
    applicationsRepositoryMock.findAll = jest.fn().mockResolvedValue([{ id: 'app-1' }]);

    const result = await service.findAll({});

    expect(result).toEqual([{ id: 'app-1' }]);
    expect(applicationsRepositoryMock.findAll).toHaveBeenCalledWith(undefined);
  });

  it('findById throws when missing', async () => {
    applicationsRepositoryMock.findWithRelations.mockResolvedValue(null);

    await expect(service.findById('missing')).rejects.toThrow('Application missing not found');
  });

  it('createFromJob throws when job missing', async () => {
    jobsRepositoryMock.findById = jest.fn().mockResolvedValue(null);

    await expect(service.createFromJob('missing')).rejects.toThrow('Job missing not found');
  });

  it('createFromJob uses ResumesRepository.findLatest and ApplicationsRepository.create', async () => {
    resumesRepositoryMock.findLatest.mockResolvedValue({ id: 'resume-current' });
    jobsRepositoryMock.findById = jest.fn().mockResolvedValue({ id: 'job-5' });
    applicationsRepositoryMock.create.mockResolvedValue({ id: 'app-5', jobId: 'job-5' });

    const application = await service.createFromJob('job-5');

    expect(resumesRepositoryMock.findLatest).toHaveBeenCalled();
    expect(applicationsRepositoryMock.create).toHaveBeenCalledWith({
      jobId: 'job-5',
      hrContactId: undefined,
      resumeId: 'resume-current',
      status: ApplicationStatus.PENDING,
    });
    expect(application).toEqual({ id: 'app-5', jobId: 'job-5' });
  });
});
