import { ResumesController } from './resumes.controller';
import { ResumesService } from './resumes.service';

describe('ResumesController', () => {
  let controller: ResumesController;
  const resumesServiceMock = {
    findAll: jest.fn(),
    findById: jest.fn(),
    create: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new ResumesController(resumesServiceMock as unknown as ResumesService);
  });

  it('findAll returns resume list', async () => {
    resumesServiceMock.findAll.mockResolvedValue([{ id: 'resume-1', content: 'test', version: 1, isBase: false, createdAt: new Date(), updatedAt: new Date() }]);

    const result = await controller.findAll();

    expect(result).toHaveLength(1);
    expect(result[0]).toHaveProperty('id', 'resume-1');
  });

  it('create returns created resume', async () => {
    const resume = { id: 'resume-2', content: 'test', version: 1, isBase: false, createdAt: new Date(), updatedAt: new Date() };
    resumesServiceMock.create.mockResolvedValue(resume);

    const result = await controller.create({ content: 'test' });

    expect(result).toHaveProperty('id', 'resume-2');
  });
});
