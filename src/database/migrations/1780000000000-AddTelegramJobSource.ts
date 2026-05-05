import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddTelegramJobSource1780000000000 implements MigrationInterface {
  name = 'AddTelegramJobSource1780000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TYPE "public"."jobs_source_enum" ADD VALUE IF NOT EXISTS 'telegram'`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TYPE "public"."jobs_source_enum_old" AS ENUM('linkedin', 'hh', 'habr')`);
    await queryRunner.query(`ALTER TABLE "jobs" ALTER COLUMN "source" TYPE "public"."jobs_source_enum_old" USING "source"::text::"public"."jobs_source_enum_old"`);
    await queryRunner.query(`DROP TYPE "public"."jobs_source_enum"`);
    await queryRunner.query(`ALTER TYPE "public"."jobs_source_enum_old" RENAME TO "jobs_source_enum"`);
  }
}
