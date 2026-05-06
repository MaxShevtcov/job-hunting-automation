import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

export class ResumeResponseDto {
  @ApiProperty()
  @Expose()
  id: string;

  @ApiProperty()
  @Expose()
  content: string;

  @ApiProperty()
  @Expose()
  version: number;

  @ApiProperty()
  @Expose()
  isBase: boolean;

  @ApiProperty()
  @Expose()
  createdAt: Date;

  @ApiProperty()
  @Expose()
  updatedAt: Date;

  constructor(partial: Partial<ResumeResponseDto>) {
    Object.assign(this, partial);
  }
}
