import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HRContact } from './entities/hr-contact.entity';
import { HRContactsRepository } from './hr-contacts.repository';

@Module({
  imports: [TypeOrmModule.forFeature([HRContact])],
  providers: [HRContactsRepository],
  exports: [HRContactsRepository],
})
export class HRContactsModule {}
