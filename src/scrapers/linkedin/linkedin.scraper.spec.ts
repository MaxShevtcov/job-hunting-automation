import { existsSync, unlinkSync } from 'fs';
import { LinkedInScraper } from './linkedin.scraper';
import { PlaywrightService } from '../playwright/playwright.service';
import { JobsRepository } from '../../jobs/jobs.repository';
import { HRContactsRepository } from '../../hr-contacts/hr-contacts.repository';

jest.mock('fs', () => ({
  existsSync: jest.fn(),
  unlinkSync: jest.fn(),
}));

describe('LinkedInScraper', () => {
  let scraper: LinkedInScraper;
  let jobsRepository: { upsert: jest.Mock };
  let hrContactsRepository: { save: jest.Mock };
  let playwrightService: { newContext: jest.Mock };
  let context: any;
  let page: any;
  const existsSyncMock = existsSync as jest.MockedFunction<typeof existsSync>;
  const unlinkSyncMock = unlinkSync as jest.MockedFunction<typeof unlinkSync>;

  beforeEach(() => {
    jest.clearAllMocks();

    jobsRepository = { upsert: jest.fn() };
    hrContactsRepository = { save: jest.fn() };

    page = {
      goto: jest.fn().mockResolvedValue(undefined),
      url: jest.fn().mockReturnValue('https://www.linkedin.com/jobs/search/'),
      locator: jest.fn(),
      fill: jest.fn().mockResolvedValue(undefined),
      click: jest.fn().mockResolvedValue(undefined),
    };

    context = {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
      storageState: jest.fn().mockResolvedValue(undefined),
    };

    playwrightService = {
      newContext: jest.fn().mockResolvedValue(context),
    };

    scraper = new LinkedInScraper(
      playwrightService as unknown as PlaywrightService,
      jobsRepository as unknown as JobsRepository,
      hrContactsRepository as unknown as HRContactsRepository,
      { email: 'test@example.com', password: 'pass', apiId: 1 } as any,
    );
    jest.spyOn(scraper as any, 'humanDelay').mockResolvedValue(undefined);
  });

  it('should reuse existing session and save LinkedIn jobs with recruiter contacts', async () => {
    existsSyncMock.mockReturnValue(true);

    const bodyLocator = { innerText: jest.fn().mockResolvedValue('Recruiter at Acme') };
    const cardsLocator = {
      count: jest.fn().mockResolvedValue(1),
      nth: jest.fn().mockReturnValue({
        locator: jest.fn((selector: string) => {
          if (selector.includes('job_card_company_link') || selector.includes('job-card-list__title')) {
            return { innerText: jest.fn().mockResolvedValue('Backend Engineer'), getAttribute: jest.fn().mockResolvedValue('/jobs/view/123/') };
          }
          return { innerText: jest.fn().mockResolvedValue('Acme Corp') };
        }),
      }),
    };

    page.locator.mockImplementation((selector: string) => {
      if (selector === 'body') return bodyLocator;
      return cardsLocator;
    });

    jobsRepository.upsert.mockResolvedValue({ id: 'job-123' });

    const count = await scraper.scrapeVacancies('backend', 'Russia');

    expect(count).toBe(1);
    expect(playwrightService.newContext).toHaveBeenCalledWith('linkedin-session.json');
    expect(jobsRepository.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceId: '123',
        title: 'Backend Engineer',
        url: 'https://www.linkedin.com/jobs/view/123/',
      }),
    );
    expect(hrContactsRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        company: 'Acme Corp',
        jobId: 'job-123',
        linkedinUrl: 'https://www.linkedin.com/jobs/search/',
      }),
    );
  });

  it('should return zero when credentials are missing and no session exists', async () => {
    existsSyncMock.mockReturnValue(false);
    scraper = new LinkedInScraper(
      playwrightService as unknown as PlaywrightService,
      jobsRepository as unknown as JobsRepository,
      hrContactsRepository as unknown as HRContactsRepository,
      { email: '', password: '', apiId: 1 } as any,
    );

    const count = await scraper.scrapeVacancies('backend');

    expect(count).toBe(0);
    expect(playwrightService.newContext).not.toHaveBeenCalled();
  });

  it('should remove expired session file and return zero when login is required', async () => {
    existsSyncMock.mockReturnValue(true);
    page.url.mockReturnValue('https://www.linkedin.com/login');
    page.locator.mockImplementation((selector: string) => ({ innerText: jest.fn().mockResolvedValue('') }));

    const count = await scraper.scrapeVacancies('backend');

    expect(count).toBe(0);
    expect(unlinkSyncMock).toHaveBeenCalledWith('linkedin-session.json');
  });
});
