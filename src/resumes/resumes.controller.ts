import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ParseUUIDPipe } from '@nestjs/common';
import { ResumesService } from './resumes.service';
import { CreateResumeDto } from './dto/create-resume.dto';
import { ResumeResponseDto } from './dto/resume-response.dto';

@ApiTags('resumes')
@ApiBearerAuth()
@Controller('resumes')
export class ResumesController {
  constructor(private readonly resumesService: ResumesService) {}

  @Get()
  @ApiOperation({ summary: 'Get all resumes' })
  @ApiResponse({ status: 200, type: [ResumeResponseDto] })
  async findAll() {
    const resumes = await this.resumesService.findAll();
    return resumes.map((resume) => new ResumeResponseDto(resume));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get resume by id' })
  @ApiResponse({ status: 200, type: ResumeResponseDto })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const resume = await this.resumesService.findById(id);
    return new ResumeResponseDto(resume);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new resume' })
  @ApiResponse({ status: 201, type: ResumeResponseDto })
  async create(@Body() dto: CreateResumeDto) {
    const resume = await this.resumesService.create(dto);
    return new ResumeResponseDto(resume);
  }
}
