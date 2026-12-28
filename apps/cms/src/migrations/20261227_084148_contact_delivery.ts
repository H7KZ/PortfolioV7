import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_payload_jobs_log_task_slug" ADD VALUE 'notifyContact';
  ALTER TYPE "public"."enum_payload_jobs_task_slug" ADD VALUE 'notifyContact';
  ALTER TABLE "contact_submissions" ADD COLUMN "possible_spam" boolean DEFAULT false;
  ALTER TABLE "contact_submissions" ADD COLUMN "notified_at" timestamp(3) with time zone;
  ALTER TABLE "contact_submissions" ADD COLUMN "submission_id" varchar;
  -- These are from before notices were stored; without a time every one of them would be announced now.
  UPDATE "contact_submissions" SET "notified_at" = "created_at";
  CREATE INDEX "contact_submissions_notified_at_idx" ON "contact_submissions" USING btree ("notified_at");
  CREATE UNIQUE INDEX "contact_submissions_submission_id_idx" ON "contact_submissions" USING btree ("submission_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   -- The old types have no name for the jobs of this task.
  DELETE FROM "payload_jobs_log" WHERE "task_slug" = 'notifyContact';
  DELETE FROM "payload_jobs" WHERE "task_slug" = 'notifyContact';
  ALTER TABLE "payload_jobs_log" ALTER COLUMN "task_slug" SET DATA TYPE text;
  DROP TYPE "public"."enum_payload_jobs_log_task_slug";
  CREATE TYPE "public"."enum_payload_jobs_log_task_slug" AS ENUM('inline', 'purgeContactSubmissions');
  ALTER TABLE "payload_jobs_log" ALTER COLUMN "task_slug" SET DATA TYPE "public"."enum_payload_jobs_log_task_slug" USING "task_slug"::"public"."enum_payload_jobs_log_task_slug";
  ALTER TABLE "payload_jobs" ALTER COLUMN "task_slug" SET DATA TYPE text;
  DROP TYPE "public"."enum_payload_jobs_task_slug";
  CREATE TYPE "public"."enum_payload_jobs_task_slug" AS ENUM('inline', 'purgeContactSubmissions');
  ALTER TABLE "payload_jobs" ALTER COLUMN "task_slug" SET DATA TYPE "public"."enum_payload_jobs_task_slug" USING "task_slug"::"public"."enum_payload_jobs_task_slug";
  DROP INDEX "contact_submissions_notified_at_idx";
  DROP INDEX "contact_submissions_submission_id_idx";
  ALTER TABLE "contact_submissions" DROP COLUMN "possible_spam";
  ALTER TABLE "contact_submissions" DROP COLUMN "notified_at";
  ALTER TABLE "contact_submissions" DROP COLUMN "submission_id";`)
}
