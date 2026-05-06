import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { JobSource } from '../enums/job-source.enum';
import { JobStatus } from '../enums/job-status.enum';

export class JobResponseDto {
  @ApiProperty()
  @Expose()
  id: string;

  @ApiProperty({ enum: JobSource })
  @Expose()
  source: JobSource;

  @ApiProperty({ required: false })
  @Expose()
  sourceId?: string;

  @ApiProperty()
  @Expose()
  url: string;

  @ApiProperty()
  @Expose()
  title: string;

  @ApiProperty()
  @Expose()
  company: string;

  @ApiProperty({ required: false })
  @Expose()
  description?: string;

  @ApiProperty({ required: false })
  @Expose()
  requirements?: string;

  @ApiProperty({ required: false })
  @Expose()
  salary?: string;

  @ApiProperty({ enum: JobStatus })
  @Expose()
  status: JobStatus;

  @ApiProperty()
  @Expose()
  scrapedAt: Date;

  @ApiProperty()
  @Expose()
  createdAt: Date;

  @ApiProperty()
  @Expose()
  updatedAt: Date;

  constructor(partial: Partial<JobResponseDto>) {
    Object.assign(this, partial);
  }
}
