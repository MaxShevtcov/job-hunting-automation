import { ApplicationsController } from './applications.controller';
import { ApplicationsService } from './applications.service';
import { ApplicationStatus } from './enums/application-status.enum';

describe('ApplicationsController', () => {
  let controller: ApplicationsController;
  const applicationsServiceMock = {
    findAll: jest.fn(),
    findById: jest.fn(),
    createFromJob: jest.fn(),
    approve: jest.fn(),
    reject: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new ApplicationsController(applicationsServiceMock as unknown as ApplicationsService);
  });

  it('findAll returns applications list', async () => {
    const application = { id: 'app-1', jobId: 'job-1', status: ApplicationStatus.PENDING, createdAt: new Date(), updatedAt: new Date() };
    applicationsServiceMock.findAll.mockResolvedValue([application]);

    const result = await controller.findAll({});

    expect(result).toHaveLength(1);
    expect(result[0]).toHaveProperty('id', 'app-1');
  });

  it('create returns created application', async () => {
    const application = { id: 'app-2', jobId: 'job-2', status: ApplicationStatus.PENDING, createdAt: new Date(), updatedAt: new Date() };
    applicationsServiceMock.createFromJob.mockResolvedValue(application);

    const result = await controller.create({ jobId: 'job-2' });

    expect(result).toHaveProperty('id', 'app-2');
  });

  it('approve calls service and returns application', async () => {
    const application = { id: 'app-3', jobId: 'job-3', status: ApplicationStatus.PENDING, createdAt: new Date(), updatedAt: new Date() };
    applicationsServiceMock.approve.mockResolvedValue(undefined);
    applicationsServiceMock.findById.mockResolvedValue(application);

    const result = await controller.approve('app-3', {});

    expect(applicationsServiceMock.approve).toHaveBeenCalledWith('app-3', {});
    expect(result.id).toEqual('app-3');
  });

  it('reject calls service and returns application', async () => {
    const application = { id: 'app-4', jobId: 'job-4', status: ApplicationStatus.PENDING, createdAt: new Date(), updatedAt: new Date() };
    applicationsServiceMock.reject.mockResolvedValue(undefined);
    applicationsServiceMock.findById.mockResolvedValue(application);

    const result = await controller.reject('app-4');

    expect(applicationsServiceMock.reject).toHaveBeenCalledWith('app-4');
    expect(result.id).toEqual('app-4');
  });
});
