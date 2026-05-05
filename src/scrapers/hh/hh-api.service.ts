import { Injectable, Inject, Logger } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { hhConfig } from '../../config/configuration';
import { JobsRepository } from '../../jobs/jobs.repository';
import { JobSource } from '../../jobs/enums/job-source.enum';

interface HhVacancySalary {
  from: number | null;
  to: number | null;
  currency: string;
}

interface HhVacancyEmployer {
  name?: string;
}

interface HhVacancy {
  id: string;
  name: string;
  alternate_url: string;
  employer?: HhVacancyEmployer;
  salary: HhVacancySalary | null;
}

@Injectable()
export class HhApiService {
  private readonly logger = new Logger(HhApiService.name);
  private readonly baseUrl: string;

  constructor(
    @Inject(hhConfig.KEY) private readonly config: ConfigType<typeof hhConfig>,
    private readonly httpService: HttpService,
    private readonly jobsRepository: JobsRepository,
  ) {
    this.baseUrl = this.config.apiBaseUrl;
  }

  async scrapeVacancies(searchText: string, areaId = 1): Promise<number> {
    let page = 0;
    let totalSaved = 0;

    while (true) {
      try {
        const response = await this.httpService.axiosRef.get(`${this.baseUrl}/vacancies`, {
          headers: this.buildHeaders(),
          params: {
            text: searchText,
            area: areaId,
            per_page: 100,
            page,
          },
        });

        const items: HhVacancy[] = response.data.items ?? [];
        if (items.length === 0) {
          break;
        }

        for (const item of items) {
          const salary = this.formatSalary(item.salary);
          await this.jobsRepository.upsert({
            source: JobSource.HH,
            sourceId: item.id,
            url: item.alternate_url,
            title: item.name,
            company: item.employer?.name ?? '',
            scrapedAt: new Date(),
            ...(salary ? { salary } : {}),
          });
          totalSaved++;
        }

        const pages = response.data.pages ?? 0;
        if (page >= pages - 1) {
          break;
        }

        page += 1;
      } catch (error: unknown) {
        this.logger.warn(`HH API scrape failed: ${String(error)}`);
        if (axiosIsUnauthorized(error)) {
          this.logger.warn('HH API token may be expired or invalid');
          break;
        }
        break;
      }
    }

    return totalSaved;
  }

  async enrichVacancy(sourceId: string): Promise<void> {
    try {
      const response = await this.httpService.axiosRef.get(`${this.baseUrl}/vacancies/${sourceId}`, {
        headers: this.buildHeaders(),
      });

      const vacancy = response.data;
      const salary = this.formatSalary(vacancy.salary);
      await this.jobsRepository.upsert({
        source: JobSource.HH,
        sourceId: vacancy.id,
        url: vacancy.alternate_url,
        title: vacancy.name,
        company: vacancy.employer?.name ?? '',
        description: vacancy.description,
        scrapedAt: new Date(),
        ...(vacancy.snippet?.requirement ? { requirements: vacancy.snippet.requirement } : {}),
        ...(salary ? { salary } : {}),
      });
    } catch (error: unknown) {
      this.logger.warn(`HH API enrich failed for ${sourceId}: ${String(error)}`);
    }
  }

  private buildHeaders() {
    const headers: Record<string, string> = {};
    if (this.config.accessToken) {
      headers.Authorization = `Bearer ${this.config.accessToken}`;
    }
    return headers;
  }

  private formatSalary(salary: HhVacancySalary | null): string | null {
    if (!salary) {
      return null;
    }

    const { from, to, currency } = salary;
    if (from && to) {
      return `${from}–${to} ${currency}`;
    }
    if (from) {
      return `от ${from} ${currency}`;
    }
    if (to) {
      return `до ${to} ${currency}`;
    }
    return null;
  }
}

function axiosIsUnauthorized(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'response' in error && (error as any).response?.status === 401;
}
