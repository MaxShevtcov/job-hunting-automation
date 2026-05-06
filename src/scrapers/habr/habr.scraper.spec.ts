import { HabrScraper } from './habr.scraper';
import { PlaywrightService } from '../playwright/playwright.service';
import { JobsRepository } from '../../jobs/jobs.repository';

describe('HabrScraper', () => {
  let scraper: HabrScraper;
  let playwrightService: { newContext: jest.Mock };
  let jobsRepository: { upsert: jest.Mock };
  let context: { newPage: jest.Mock; close: jest.Mock };
  let page: { goto: jest.Mock; locator: jest.Mock };

  beforeEach(() => {
    jest.clearAllMocks();

    jobsRepository = {
      upsert: jest.fn().mockResolvedValue(undefined),
    };

    page = {
      goto: jest.fn().mockResolvedValue(undefined),
      locator: jest.fn(),
    };

    context = {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
    };

    playwrightService = {
      newContext: jest.fn().mockResolvedValue(context),
    };

    scraper = new HabrScraper(playwrightService as unknown as PlaywrightService, jobsRepository as unknown as JobsRepository);
    jest.spyOn(scraper as any, 'humanDelay').mockResolvedValue(undefined);
  });

  it('should scrape multiple Habr pages and save found vacancies', async () => {
    const bodyLocator = { innerText: jest.fn().mockResolvedValue('OK') };
    const titleLocator = { innerText: jest.fn().mockResolvedValue('Backend Developer'), getAttribute: jest.fn().mockResolvedValue('/vacancies/123') };
    const companyLocator = { innerText: jest.fn().mockResolvedValue('Acme Corp') };
    const salaryLocator = { innerText: jest.fn().mockResolvedValue('200k') };
    const card = {
      locator: jest.fn((selector: string) => {
        if (selector.includes('/vacancies/')) return titleLocator;
        if (selector.includes('company')) return companyLocator;
        return salaryLocator;
      }),
    };
    const cardsLocator = {
      count: jest.fn().mockResolvedValue(1),
      nth: jest.fn().mockReturnValue(card),
    };

    page.locator.mockImplementation((selector: string) => {
      if (selector === 'body') return bodyLocator;
      return cardsLocator;
    });

    const count = await scraper.scrapeVacancies('backend');

    expect(count).toBe(1);
    expect(page.goto).toHaveBeenCalledWith('https://career.habr.com/vacancies?q=backend&type=all&page=1');
    expect(jobsRepository.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        sourceId: '123',
        title: 'Backend Developer',
        company: 'Acme Corp',
        salary: '200k',
      }),
    );
    expect(context.close).toHaveBeenCalled();
  });

  it('should detect ban text and stop scraping immediately', async () => {
    const bodyLocator = { innerText: jest.fn().mockResolvedValue('403 Forbidden') };
    page.locator.mockImplementation((selector: string) => bodyLocator);

    const result = await scraper.scrapeVacancies('backend');

    expect(result).toBe(0);
    expect(jobsRepository.upsert).not.toHaveBeenCalled();
    expect(context.close).toHaveBeenCalled();
  });
});
