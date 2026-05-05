import { MigrationInterface, QueryRunner } from "typeorm";

export class InitialSchema1778001200730 implements MigrationInterface {
    name = 'InitialSchema1778001200730'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "hr_contacts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying NOT NULL, "linkedinUrl" character varying, "telegramUsername" character varying, "company" character varying, "jobId" uuid NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_15d4c6fec75a2caa96c0fa5b940" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_f1a15df18a29aed37d4db1b952" ON "hr_contacts" ("linkedinUrl") `);
        await queryRunner.query(`CREATE INDEX "IDX_80da9f452c8281c7d7a08c6e8c" ON "hr_contacts" ("jobId") `);
        await queryRunner.query(`CREATE TYPE "public"."jobs_source_enum" AS ENUM('linkedin', 'hh', 'habr')`);
        await queryRunner.query(`CREATE TYPE "public"."jobs_status_enum" AS ENUM('new', 'matched', 'applied', 'rejected', 'archived')`);
        await queryRunner.query(`CREATE TABLE "jobs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "source" "public"."jobs_source_enum" NOT NULL, "sourceId" character varying, "url" character varying NOT NULL, "title" character varying NOT NULL, "company" character varying NOT NULL, "description" text, "requirements" text, "salary" character varying, "status" "public"."jobs_status_enum" NOT NULL DEFAULT 'new', "scrapedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_9aff154c36c133be0cf9d64d767" UNIQUE ("url"), CONSTRAINT "PK_cf0a6c42b72fcc7f7c237def345" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_a0c30e3eb9649fe7fbcd336a63" ON "jobs" ("status") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_75a8584c7a1be29a20980e693e" ON "jobs" ("source", "sourceId") `);
        await queryRunner.query(`CREATE TABLE "resumes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "content" text NOT NULL, "version" integer NOT NULL DEFAULT '1', "isBase" boolean NOT NULL DEFAULT false, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_9c8677802096d6baece48429d2e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."correspondence_direction_enum" AS ENUM('in', 'out')`);
        await queryRunner.query(`CREATE TYPE "public"."correspondence_platform_enum" AS ENUM('telegram', 'linkedin', 'email')`);
        await queryRunner.query(`CREATE TABLE "correspondence" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "applicationId" uuid NOT NULL, "direction" "public"."correspondence_direction_enum" NOT NULL, "content" text NOT NULL, "platform" "public"."correspondence_platform_enum" NOT NULL DEFAULT 'telegram', "embeddedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_2098dfdc4d7742da8467be3fb3a" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_653242013bff2fc738ee9701da" ON "correspondence" ("applicationId") `);
        await queryRunner.query(`CREATE TYPE "public"."applications_status_enum" AS ENUM('draft', 'pending', 'applied', 'replied', 'offered', 'rejected')`);
        await queryRunner.query(`CREATE TABLE "applications" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "jobId" uuid NOT NULL, "hrContactId" uuid, "resumeId" uuid, "coverLetter" text, "messageDraft" text, "status" "public"."applications_status_enum" NOT NULL DEFAULT 'draft', "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_938c0a27255637bde919591888f" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_8ee114cee92e995a9e75c05cfb" ON "applications" ("status") `);
        await queryRunner.query(`CREATE INDEX "IDX_f6ebb8bc5061068e4dd97df3c7" ON "applications" ("jobId") `);
        await queryRunner.query(`ALTER TABLE "hr_contacts" ADD CONSTRAINT "FK_80da9f452c8281c7d7a08c6e8ca" FOREIGN KEY ("jobId") REFERENCES "jobs"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "correspondence" ADD CONSTRAINT "FK_653242013bff2fc738ee9701dac" FOREIGN KEY ("applicationId") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "applications" ADD CONSTRAINT "FK_f6ebb8bc5061068e4dd97df3c77" FOREIGN KEY ("jobId") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "applications" ADD CONSTRAINT "FK_7c857cf2088ce09be383303088f" FOREIGN KEY ("hrContactId") REFERENCES "hr_contacts"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "applications" ADD CONSTRAINT "FK_d44ce04dbc9ccd1e12437083abc" FOREIGN KEY ("resumeId") REFERENCES "resumes"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "applications" DROP CONSTRAINT "FK_d44ce04dbc9ccd1e12437083abc"`);
        await queryRunner.query(`ALTER TABLE "applications" DROP CONSTRAINT "FK_7c857cf2088ce09be383303088f"`);
        await queryRunner.query(`ALTER TABLE "applications" DROP CONSTRAINT "FK_f6ebb8bc5061068e4dd97df3c77"`);
        await queryRunner.query(`ALTER TABLE "correspondence" DROP CONSTRAINT "FK_653242013bff2fc738ee9701dac"`);
        await queryRunner.query(`ALTER TABLE "hr_contacts" DROP CONSTRAINT "FK_80da9f452c8281c7d7a08c6e8ca"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_f6ebb8bc5061068e4dd97df3c7"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_8ee114cee92e995a9e75c05cfb"`);
        await queryRunner.query(`DROP TABLE "applications"`);
        await queryRunner.query(`DROP TYPE "public"."applications_status_enum"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_653242013bff2fc738ee9701da"`);
        await queryRunner.query(`DROP TABLE "correspondence"`);
        await queryRunner.query(`DROP TYPE "public"."correspondence_platform_enum"`);
        await queryRunner.query(`DROP TYPE "public"."correspondence_direction_enum"`);
        await queryRunner.query(`DROP TABLE "resumes"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_75a8584c7a1be29a20980e693e"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a0c30e3eb9649fe7fbcd336a63"`);
        await queryRunner.query(`DROP TABLE "jobs"`);
        await queryRunner.query(`DROP TYPE "public"."jobs_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."jobs_source_enum"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_80da9f452c8281c7d7a08c6e8c"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_f1a15df18a29aed37d4db1b952"`);
        await queryRunner.query(`DROP TABLE "hr_contacts"`);
    }

}
