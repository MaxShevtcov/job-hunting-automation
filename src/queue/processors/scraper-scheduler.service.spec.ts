import { ScraperSchedulerService } from './scraper-scheduler.service';

describe('ScraperSchedulerService', () => {
  let service: ScraperSchedulerService;
  let scraperQueue: { add: jest.Mock };
  let communicationQueue: { add: jest.Mock };

  beforeEach(() => {
    scraperQueue = { add: jest.fn().mockResolvedValue(undefined) };
    communicationQueue = { add: jest.fn().mockResolvedValue(undefined) };
    service = new ScraperSchedulerService(scraperQueue as any, communicationQueue as any);
  });

  it('should schedule telegram scraping', async () => {
    await service.scheduleTelegram();
    expect(scraperQueue.add).toHaveBeenCalledWith('scrape-telegram', {});
  });

  it('should schedule hh scraping with backend keywords', async () => {
    await service.scheduleHh();
    expect(scraperQueue.add).toHaveBeenCalledWith('scrape-hh', { keywords: 'backend разработчик' });
  });

  it('should schedule habr scraping with backend keywords', async () => {
    await service.scheduleHabr();
    expect(scraperQueue.add).toHaveBeenCalledWith('scrape-habr', { keywords: 'backend' });
  });

  it('should schedule linkedin scraping with Russia location', async () => {
    await service.scheduleLinkedin();
    expect(scraperQueue.add).toHaveBeenCalledWith('scrape-linkedin', {
      keywords: 'backend engineer',
      location: 'Russia',
    });
  });

  it('should schedule check inbox on communication queue', async () => {
    await service.scheduleCheckInbox();
    expect(communicationQueue.add).toHaveBeenCalledWith('check-inbox', {});
  });
});
