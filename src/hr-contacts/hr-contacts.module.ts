import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HRContact } from './entities/hr-contact.entity';
import { HRContactsController } from './hr-contacts.controller';
import { HRContactsRepository } from './hr-contacts.repository';
import { HRContactsService } from './hr-contacts.service';

@Module({
  imports: [TypeOrmModule.forFeature([HRContact])],
  controllers: [HRContactsController],
  providers: [HRContactsRepository, HRContactsService],
  exports: [HRContactsService, HRContactsRepository],
})
export class HRContactsModule {}
