import { JobsRepository } from './jobs.repository';
import { Job } from './entities/job.entity';
import { JobSource } from './enums/job-source.enum';
import { JobStatus } from './enums/job-status.enum';
import { Repository } from 'typeorm';

const mockRepo = {
  findOneBy: jest.fn(),
  find: jest.fn(),
  findAndCount: jest.fn(),
  createQueryBuilder: jest.fn(),
} as unknown as Repository<Job>;

describe('JobsRepository', () => {
  let repository: JobsRepository;

  beforeEach(() => {
    repository = new JobsRepository(mockRepo);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should find job by id', async () => {
    const expected = { id: '123', source: JobSource.HH, title: 'QA engineer' } as Job;
    mockRepo.findOneBy = jest.fn().mockResolvedValue(expected);

    const result = await repository.findById('123');

    expect(mockRepo.findOneBy).toHaveBeenCalledWith({ id: '123' });
    expect(result).toBe(expected);
  });

  it('should find jobs by source', async () => {
    const expected = [{ id: '123', source: JobSource.HH } as Job];
    mockRepo.find = jest.fn().mockResolvedValue(expected);

    const result = await repository.findBySource(JobSource.HH);

    expect(mockRepo.find).toHaveBeenCalledWith({ where: { source: JobSource.HH }, order: { scrapedAt: 'DESC' } });
    expect(result).toBe(expected);
  });

  it('should find jobs by status', async () => {
    const expected = [{ id: '456', status: JobStatus.NEW } as Job];
    mockRepo.find = jest.fn().mockResolvedValue(expected);

    const result = await repository.findByStatus(JobStatus.NEW);

    expect(mockRepo.find).toHaveBeenCalledWith({ where: { status: JobStatus.NEW }, order: { scrapedAt: 'DESC' } });
    expect(result).toBe(expected);
  });
});
