import { ParseUUIDPipe, ValidationPipe } from '@nestjs/common';
import { JobsController } from './jobs.controller';
import { JobsService } from './jobs.service';
import { JobStatus } from './enums/job-status.enum';
import { UpdateJobStatusDto } from './dto/update-job-status.dto';

describe('JobsController', () => {
  let controller: JobsController;
  const jobsServiceMock = {
    findAll: jest.fn(),
    findById: jest.fn(),
    updateStatus: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new JobsController(jobsServiceMock as unknown as JobsService);
  });

  it('findAll returns mapped jobs', async () => {
    jobsServiceMock.findAll.mockResolvedValue([{ id: 'job-1', title: 'Job 1', company: 'Acme', url: 'http://', source: 'hh', status: JobStatus.NEW, scrapedAt: new Date(), createdAt: new Date(), updatedAt: new Date() }]);

    const result = await controller.findAll({ offset: 0, limit: 20 });

    expect(result).toHaveLength(1);
    expect(result[0]).toHaveProperty('id', 'job-1');
  });

  it('findOne returns single job response', async () => {
    const job = { id: 'job-2', title: 'Job 2', company: 'Acme', url: 'http://', source: 'hh', status: JobStatus.NEW, scrapedAt: new Date(), createdAt: new Date(), updatedAt: new Date() };
    jobsServiceMock.findById.mockResolvedValue(job);

    const result = await controller.findOne('job-2');

    expect(result).toBeInstanceOf(Object);
    expect(result.id).toEqual('job-2');
  });

  it('updateStatus returns updated job response', async () => {
    const job = { id: 'job-3', title: 'Job 3', company: 'Acme', url: 'http://', source: 'hh', status: JobStatus.MATCHED, scrapedAt: new Date(), createdAt: new Date(), updatedAt: new Date() };
    jobsServiceMock.updateStatus.mockResolvedValue(job);

    const result = await controller.updateStatus('job-3', { status: JobStatus.MATCHED });

    expect(result).toBeInstanceOf(Object);
    expect(result.status).toEqual(JobStatus.MATCHED);
  });

  it('updateJobStatus validation rejects invalid status', async () => {
    const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
    const invalidDto = { status: 'INVALID' };

    await expect(pipe.transform(invalidDto, { metatype: UpdateJobStatusDto, type: 'body' })).rejects.toThrow();
  });

  it('ParseUUIDPipe rejects invalid uuid', async () => {
    const pipe = new ParseUUIDPipe();
    await expect(pipe.transform('not-a-uuid', { type: 'param', metatype: String, data: 'id' })).rejects.toThrow();
  });
});
