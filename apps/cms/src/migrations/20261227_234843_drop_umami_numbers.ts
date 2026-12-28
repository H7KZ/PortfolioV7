import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// A number that came from Umami becomes a typed one. The site has shown the typed value for it already, so no page changes.
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "projects_impact" ALTER COLUMN "live" SET DATA TYPE text;
  ALTER TABLE "projects_impact" ALTER COLUMN "live" SET DEFAULT 'none'::text;
  UPDATE "projects_impact" SET "live" = 'none' WHERE "live" = 'umamiVisitors';
  DROP TYPE "public"."enum_projects_impact_live";
  CREATE TYPE "public"."enum_projects_impact_live" AS ENUM('none', 'pluginDownloads');
  ALTER TABLE "projects_impact" ALTER COLUMN "live" SET DEFAULT 'none'::"public"."enum_projects_impact_live";
  ALTER TABLE "projects_impact" ALTER COLUMN "live" SET DATA TYPE "public"."enum_projects_impact_live" USING "live"::"public"."enum_projects_impact_live";
  ALTER TABLE "_projects_v_version_impact" ALTER COLUMN "live" SET DATA TYPE text;
  ALTER TABLE "_projects_v_version_impact" ALTER COLUMN "live" SET DEFAULT 'none'::text;
  UPDATE "_projects_v_version_impact" SET "live" = 'none' WHERE "live" = 'umamiVisitors';
  DROP TYPE "public"."enum__projects_v_version_impact_live";
  CREATE TYPE "public"."enum__projects_v_version_impact_live" AS ENUM('none', 'pluginDownloads');
  ALTER TABLE "_projects_v_version_impact" ALTER COLUMN "live" SET DEFAULT 'none'::"public"."enum__projects_v_version_impact_live";
  ALTER TABLE "_projects_v_version_impact" ALTER COLUMN "live" SET DATA TYPE "public"."enum__projects_v_version_impact_live" USING "live"::"public"."enum__projects_v_version_impact_live";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_projects_impact_live" ADD VALUE 'umamiVisitors';
  ALTER TYPE "public"."enum__projects_v_version_impact_live" ADD VALUE 'umamiVisitors';`)
}
