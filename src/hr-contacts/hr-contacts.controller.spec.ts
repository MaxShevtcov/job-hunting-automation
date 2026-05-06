import { HRContactsController } from './hr-contacts.controller';
import { HRContactsService } from './hr-contacts.service';

describe('HRContactsController', () => {
  let controller: HRContactsController;
  const hrContactsServiceMock = {
    findAll: jest.fn(),
    findById: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new HRContactsController(hrContactsServiceMock as unknown as HRContactsService);
  });

  it('findAll returns contact list', async () => {
    hrContactsServiceMock.findAll.mockResolvedValue([{ id: 'contact-1', name: 'Jane Doe', jobId: 'job-1', createdAt: new Date(), updatedAt: new Date() }]);

    const result = await controller.findAll({ offset: 0, limit: 20 });

    expect(result).toHaveLength(1);
    expect(result[0]).toHaveProperty('id', 'contact-1');
  });

  it('findOne returns a contact', async () => {
    hrContactsServiceMock.findById.mockResolvedValue({ id: 'contact-2', name: 'John Doe', jobId: 'job-2', createdAt: new Date(), updatedAt: new Date() });

    const result = await controller.findOne('contact-2');

    expect(result).toHaveProperty('id', 'contact-2');
  });
});
