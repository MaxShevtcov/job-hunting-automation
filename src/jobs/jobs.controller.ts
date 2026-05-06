import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ParseUUIDPipe } from '@nestjs/common';
import { JobsService } from './jobs.service';
import { FindJobsQueryDto } from './dto/find-jobs-query.dto';
import { UpdateJobStatusDto } from './dto/update-job-status.dto';
import { JobResponseDto } from './dto/job-response.dto';

@ApiTags('jobs')
@ApiBearerAuth()
@Controller('jobs')
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Get()
  @ApiOperation({ summary: 'Get jobs paginated and filtered' })
  @ApiResponse({ status: 200, type: [JobResponseDto] })
  async findAll(@Query() query: FindJobsQueryDto) {
    const jobs = await this.jobsService.findAll(query);
    return jobs.map((job) => new JobResponseDto(job));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single job by id' })
  @ApiResponse({ status: 200, type: JobResponseDto })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const job = await this.jobsService.findById(id);
    return new JobResponseDto(job);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update job status' })
  @ApiResponse({ status: 200, type: JobResponseDto })
  async updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateJobStatusDto,
  ) {
    const job = await this.jobsService.updateStatus(id, dto);
    return new JobResponseDto(job);
  }
}
