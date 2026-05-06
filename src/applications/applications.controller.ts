import { Body, Controller, Get, Param, Post, Query, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApplicationsService } from './applications.service';
import { CreateApplicationDto } from './dto/create-application.dto';
import { FindApplicationsQueryDto } from './dto/find-applications-query.dto';
import { ApproveApplicationDto } from './dto/approve-application.dto';
import { ApplicationResponseDto } from './dto/application-response.dto';

@ApiTags('applications')
@ApiBearerAuth()
@Controller('applications')
export class ApplicationsController {
  constructor(private readonly applicationsService: ApplicationsService) {}

  @Get()
  @ApiOperation({ summary: 'Get applications' })
  @ApiResponse({ status: 200, type: [ApplicationResponseDto] })
  async findAll(@Query() query: FindApplicationsQueryDto) {
    const applications = await this.applicationsService.findAll(query);
    return applications.map((application) => new ApplicationResponseDto(application));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get application by id' })
  @ApiResponse({ status: 200, type: ApplicationResponseDto })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const application = await this.applicationsService.findById(id);
    return new ApplicationResponseDto(application);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new application from a job' })
  @ApiResponse({ status: 201, type: ApplicationResponseDto })
  async create(@Body() dto: CreateApplicationDto) {
    const application = await this.applicationsService.createFromJob(dto.jobId, dto.hrContactId);
    return new ApplicationResponseDto(application);
  }

  @Post(':id/approve')
  @ApiOperation({ summary: 'Approve application and send message' })
  @ApiResponse({ status: 200, type: ApplicationResponseDto })
  async approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApproveApplicationDto,
  ) {
    await this.applicationsService.approve(id, dto);
    const application = await this.applicationsService.findById(id);
    return new ApplicationResponseDto(application);
  }

  @Post(':id/reject')
  @ApiOperation({ summary: 'Reject application' })
  @ApiResponse({ status: 200, type: ApplicationResponseDto })
  async reject(@Param('id', ParseUUIDPipe) id: string) {
    await this.applicationsService.reject(id);
    const application = await this.applicationsService.findById(id);
    return new ApplicationResponseDto(application);
  }
}
