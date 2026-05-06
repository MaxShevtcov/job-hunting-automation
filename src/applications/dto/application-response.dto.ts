import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { ApplicationStatus } from '../enums/application-status.enum';
import { HRContact } from '../../hr-contacts/entities/hr-contact.entity';
import { Job } from '../../jobs/entities/job.entity';
import { Resume } from '../../resumes/entities/resume.entity';

export class ApplicationResponseDto {
  @ApiProperty()
  @Expose()
  id: string;

  @ApiProperty({ format: 'uuid' })
  @Expose()
  jobId: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @Expose()
  hrContactId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @Expose()
  resumeId?: string;

  @ApiPropertyOptional({ enum: ApplicationStatus })
  @Expose()
  status: ApplicationStatus;

  @ApiPropertyOptional()
  @Expose()
  coverLetter?: string;

  @ApiPropertyOptional()
  @Expose()
  messageDraft?: string;

  @ApiProperty()
  @Expose()
  createdAt: Date;

  @ApiProperty()
  @Expose()
  updatedAt: Date;

  @ApiPropertyOptional({ type: () => Job })
  @Expose()
  @Type(() => Job)
  job?: Job;

  @ApiPropertyOptional({ type: () => HRContact })
  @Expose()
  @Type(() => HRContact)
  hrContact?: HRContact;

  @ApiPropertyOptional({ type: () => Resume })
  @Expose()
  @Type(() => Resume)
  resume?: Resume;

  constructor(partial: Partial<ApplicationResponseDto>) {
    Object.assign(this, partial);
  }
}
