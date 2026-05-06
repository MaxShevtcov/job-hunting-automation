import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

export class HRContactResponseDto {
  @ApiProperty()
  @Expose()
  id: string;

  @ApiProperty()
  @Expose()
  name: string;

  @ApiProperty({ required: false })
  @Expose()
  linkedinUrl?: string;

  @ApiProperty({ required: false })
  @Expose()
  telegramUsername?: string;

  @ApiProperty({ required: false })
  @Expose()
  company?: string;

  @ApiProperty({ format: 'uuid' })
  @Expose()
  jobId: string;

  @ApiProperty()
  @Expose()
  createdAt: Date;

  @ApiProperty()
  @Expose()
  updatedAt: Date;

  constructor(partial: Partial<HRContactResponseDto>) {
    Object.assign(this, partial);
  }
}
