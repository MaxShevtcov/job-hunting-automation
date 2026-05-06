import { HhApiService } from './hh-api.service';
import { JobsRepository } from '../../jobs/jobs.repository';

const httpService = {
  axiosRef: {
    get: jest.fn(),
  },
};

const jobsRepository = {
  upsert: jest.fn().mockResolvedValue(undefined),
};

describe('HhApiService', () => {
  let service: HhApiService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new HhApiService(
      { apiBaseUrl: 'https://api.hh.ru', accessToken: 'token' } as any,
      httpService as any,
      jobsRepository as unknown as JobsRepository,
    );
  });

  it('should paginate through HH pages and save all vacancies', async () => {
    httpService.axiosRef.get
      .mockResolvedValueOnce({
        data: {
          items: [
            {
              id: '1',
              name: 'Backend Engineer',
              alternate_url: 'https://hh.ru/vacancy/1',
              employer: { name: 'Acme' },
              salary: { from: 100, to: 200, currency: 'RUB' },
            },
          ],
          pages: 2,
        },
      })
      .mockResolvedValueOnce({
        data: {
          items: [
            {
              id: '2',
              name: 'QA Engineer',
              alternate_url: 'https://hh.ru/vacancy/2',
              employer: { name: 'Beta' },
              salary: { from: 150, to: null, currency: 'RUB' },
            },
          ],
          pages: 2,
        },
      });

    const count = await service.scrapeVacancies('backend');

    expect(count).toBe(2);
    expect(httpService.axiosRef.get).toHaveBeenCalledTimes(2);
    expect(httpService.axiosRef.get).toHaveBeenCalledWith(
      'https://api.hh.ru/vacancies',
      expect.objectContaining({
        headers: { Authorization: 'Bearer token' },
        params: expect.objectContaining({ text: 'backend', page: 0 }),
      }),
    );
    expect(jobsRepository.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceId: '1',
        salary: '100–200 RUB',
      }),
    );
    expect(jobsRepository.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceId: '2',
        salary: 'от 150 RUB',
      }),
    );
  });

  it('should stop scraping on unauthorized error and return zero', async () => {
    httpService.axiosRef.get.mockRejectedValueOnce({ response: { status: 401 } });

    const count = await service.scrapeVacancies('backend');

    expect(count).toBe(0);
    expect(jobsRepository.upsert).not.toHaveBeenCalled();
  });
});
