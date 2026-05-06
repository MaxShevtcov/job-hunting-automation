import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ParseUUIDPipe } from '@nestjs/common';
import { HRContactsService } from './hr-contacts.service';
import { FindHRContactsQueryDto } from './dto/find-hr-contacts-query.dto';
import { HRContactResponseDto } from './dto/hr-contact-response.dto';

@ApiTags('hr-contacts')
@ApiBearerAuth()
@Controller('hr-contacts')
export class HRContactsController {
  constructor(private readonly hrContactsService: HRContactsService) {}

  @Get()
  @ApiOperation({ summary: 'Get HR contacts' })
  @ApiResponse({ status: 200, type: [HRContactResponseDto] })
  async findAll(@Query() query: FindHRContactsQueryDto) {
    const contacts = await this.hrContactsService.findAll(query);
    return contacts.map((contact) => new HRContactResponseDto(contact));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get HR contact by id' })
  @ApiResponse({ status: 200, type: HRContactResponseDto })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    const contact = await this.hrContactsService.findById(id);
    return new HRContactResponseDto(contact);
  }
}
