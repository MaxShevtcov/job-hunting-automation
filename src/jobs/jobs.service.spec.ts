import { JobsService } from './jobs.service';
import { JobsRepository } from './jobs.repository';
import { JobStatus } from './enums/job-status.enum';

describe('JobsService', () => {
  let service: JobsService;
  const jobsRepositoryMock = {
    findPaginated: jest.fn(),
    findById: jest.fn(),
    updateStatus: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new JobsService(jobsRepositoryMock as unknown as JobsRepository);
  });

  it('findAll forwards filters to repository', async () => {
    jobsRepositoryMock.findPaginated.mockResolvedValue([[], 0]);

    await service.findAll({ status: JobStatus.NEW, source: 'hh' as any, offset: 5, limit: 10 });

    expect(jobsRepositoryMock.findPaginated).toHaveBeenCalledWith(5, 10, JobStatus.NEW, 'hh');
  });

  it('findById returns job when found', async () => {
    const job = { id: 'job-1', title: 'Test Job' };
    jobsRepositoryMock.findById.mockResolvedValue(job);

    await expect(service.findById('job-1')).resolves.toEqual(job);
  });

  it('findById throws when missing', async () => {
    jobsRepositoryMock.findById.mockResolvedValue(null);

    await expect(service.findById('missing')).rejects.toThrow('Job missing not found');
  });

  it('updateStatus updates existing job', async () => {
    const job = { id: 'job-2', title: 'Updated Job' };
    jobsRepositoryMock.findById.mockResolvedValueOnce(job).mockResolvedValueOnce(job);
    jobsRepositoryMock.updateStatus.mockResolvedValue({ affected: 1 });

    await expect(service.updateStatus('job-2', { status: JobStatus.MATCHED })).resolves.toEqual(job);
    expect(jobsRepositoryMock.updateStatus).toHaveBeenCalledWith('job-2', JobStatus.MATCHED);
  });
});
