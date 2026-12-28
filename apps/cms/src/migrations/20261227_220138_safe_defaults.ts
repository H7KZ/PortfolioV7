import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "redirects" ALTER COLUMN "permanent" SET DEFAULT false;
  ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'reader';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "redirects" ALTER COLUMN "permanent" SET DEFAULT true;
  ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'admin';`)
}
