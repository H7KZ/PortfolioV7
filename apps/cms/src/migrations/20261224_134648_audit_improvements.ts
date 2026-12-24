import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_projects_impact_live" AS ENUM('none', 'pluginDownloads', 'umamiVisitors');
  CREATE TYPE "public"."enum__projects_v_version_impact_live" AS ENUM('none', 'pluginDownloads', 'umamiVisitors');
  CREATE TYPE "public"."enum_pages_language" AS ENUM('both', 'en', 'cs');
  CREATE TYPE "public"."enum_pages_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__pages_v_version_language" AS ENUM('both', 'en', 'cs');
  CREATE TYPE "public"."enum__pages_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__pages_v_published_locale" AS ENUM('en', 'cs');
  CREATE TYPE "public"."enum_home_more_items_kind" AS ENUM('client', 'open');
  CREATE TYPE "public"."enum__home_v_version_more_items_kind" AS ENUM('client', 'open');
  CREATE TABLE "projects_links" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"href" varchar
  );
  
  CREATE TABLE "projects_links_locales" (
  	"label" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" varchar NOT NULL
  );
  
  CREATE TABLE "_projects_v_version_links" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"href" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_projects_v_version_links_locales" (
  	"label" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "pages_faq" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL
  );
  
  CREATE TABLE "pages_faq_locales" (
  	"question" varchar,
  	"answer" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" varchar NOT NULL
  );
  
  CREATE TABLE "pages" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"slug" varchar,
  	"language" "enum_pages_language" DEFAULT 'both',
  	"cta_href" varchar,
  	"show_now" boolean,
  	"show_services" boolean,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"_status" "enum_pages_status" DEFAULT 'draft'
  );
  
  CREATE TABLE "pages_locales" (
  	"label" varchar,
  	"title" varchar,
  	"lede" varchar,
  	"cta_label" varchar,
  	"content" jsonb,
  	"content_html" varchar,
  	"projects_heading" varchar,
  	"faq_heading" varchar,
  	"meta_title" varchar,
  	"meta_description" varchar,
  	"meta_image_id" integer,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "pages_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"projects_id" integer
  );
  
  CREATE TABLE "_pages_v_version_faq" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_pages_v_version_faq_locales" (
  	"question" varchar,
  	"answer" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "_pages_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_slug" varchar,
  	"version_language" "enum__pages_v_version_language" DEFAULT 'both',
  	"version_cta_href" varchar,
  	"version_show_now" boolean,
  	"version_show_services" boolean,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version__status" "enum__pages_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"snapshot" boolean,
  	"published_locale" "enum__pages_v_published_locale",
  	"latest" boolean
  );
  
  CREATE TABLE "_pages_v_locales" (
  	"version_label" varchar,
  	"version_title" varchar,
  	"version_lede" varchar,
  	"version_cta_label" varchar,
  	"version_content" jsonb,
  	"version_content_html" varchar,
  	"version_projects_heading" varchar,
  	"version_faq_heading" varchar,
  	"version_meta_title" varchar,
  	"version_meta_description" varchar,
  	"version_meta_image_id" integer,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "_pages_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"projects_id" integer
  );
  
  ALTER TABLE "projects_impact" ADD COLUMN "live" "enum_projects_impact_live" DEFAULT 'none';
  ALTER TABLE "projects_impact" ADD COLUMN "live_source" varchar;
  ALTER TABLE "projects_impact_locales" ADD COLUMN "live_sub" varchar;
  ALTER TABLE "projects_contributions" ADD COLUMN "image_id" integer;
  ALTER TABLE "projects_contributions" ADD COLUMN "path" varchar;
  ALTER TABLE "projects_contributions_locales" ADD COLUMN "image_local_id" integer;
  ALTER TABLE "projects_screens_locales" ADD COLUMN "image_local_id" integer;
  ALTER TABLE "projects_screens_locales" ADD COLUMN "caption" varchar;
  ALTER TABLE "projects" ADD COLUMN "accent" varchar;
  ALTER TABLE "projects" ADD COLUMN "video_id" integer;
  ALTER TABLE "projects_locales" ADD COLUMN "thumbnail_local_id" integer;
  ALTER TABLE "projects_locales" ADD COLUMN "video_label" varchar;
  ALTER TABLE "projects_locales" ADD COLUMN "learned" varchar;
  ALTER TABLE "_projects_v_version_impact" ADD COLUMN "live" "enum__projects_v_version_impact_live" DEFAULT 'none';
  ALTER TABLE "_projects_v_version_impact" ADD COLUMN "live_source" varchar;
  ALTER TABLE "_projects_v_version_impact_locales" ADD COLUMN "live_sub" varchar;
  ALTER TABLE "_projects_v_version_contributions" ADD COLUMN "image_id" integer;
  ALTER TABLE "_projects_v_version_contributions" ADD COLUMN "path" varchar;
  ALTER TABLE "_projects_v_version_contributions_locales" ADD COLUMN "image_local_id" integer;
  ALTER TABLE "_projects_v_version_screens_locales" ADD COLUMN "image_local_id" integer;
  ALTER TABLE "_projects_v_version_screens_locales" ADD COLUMN "caption" varchar;
  ALTER TABLE "_projects_v" ADD COLUMN "version_accent" varchar;
  ALTER TABLE "_projects_v" ADD COLUMN "version_video_id" integer;
  ALTER TABLE "_projects_v_locales" ADD COLUMN "version_thumbnail_local_id" integer;
  ALTER TABLE "_projects_v_locales" ADD COLUMN "version_video_label" varchar;
  ALTER TABLE "_projects_v_locales" ADD COLUMN "version_learned" varchar;
  ALTER TABLE "posts" ADD COLUMN "related_project_id" integer;
  ALTER TABLE "_posts_v" ADD COLUMN "version_related_project_id" integer;
  ALTER TABLE "experience" ADD COLUMN "href" varchar;
  ALTER TABLE "_experience_v" ADD COLUMN "version_href" varchar;
  ALTER TABLE "testimonials" ADD COLUMN "project_id" integer;
  ALTER TABLE "_testimonials_v" ADD COLUMN "version_project_id" integer;
  ALTER TABLE "services" ADD COLUMN "topic" varchar;
  ALTER TABLE "services_locales" ADD COLUMN "price" varchar;
  ALTER TABLE "services_locales" ADD COLUMN "cta_label" varchar;
  ALTER TABLE "_services_v" ADD COLUMN "version_topic" varchar;
  ALTER TABLE "_services_v_locales" ADD COLUMN "version_price" varchar;
  ALTER TABLE "_services_v_locales" ADD COLUMN "version_cta_label" varchar;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "pages_id" integer;
  ALTER TABLE "home_now_items" ADD COLUMN "href" varchar;
  ALTER TABLE "home_now_items_locales" ADD COLUMN "detail" varchar;
  ALTER TABLE "home_more_items" ADD COLUMN "kind" "enum_home_more_items_kind" DEFAULT 'client';
  ALTER TABLE "home_locales" ADD COLUMN "now_more_label" varchar;
  ALTER TABLE "home_locales" ADD COLUMN "now_updated" varchar;
  ALTER TABLE "home_locales" ADD COLUMN "more_client_label" varchar;
  ALTER TABLE "home_locales" ADD COLUMN "more_open_label" varchar;
  ALTER TABLE "_home_v_version_now_items" ADD COLUMN "href" varchar;
  ALTER TABLE "_home_v_version_now_items_locales" ADD COLUMN "detail" varchar;
  ALTER TABLE "_home_v_version_more_items" ADD COLUMN "kind" "enum__home_v_version_more_items_kind" DEFAULT 'client';
  ALTER TABLE "_home_v_locales" ADD COLUMN "version_now_more_label" varchar;
  ALTER TABLE "_home_v_locales" ADD COLUMN "version_now_updated" varchar;
  ALTER TABLE "_home_v_locales" ADD COLUMN "version_more_client_label" varchar;
  ALTER TABLE "_home_v_locales" ADD COLUMN "version_more_open_label" varchar;
  ALTER TABLE "resume_locales" ADD COLUMN "cv_local_id" integer;
  ALTER TABLE "resume_locales" ADD COLUMN "show_more_label" varchar;
  ALTER TABLE "resume_locales" ADD COLUMN "show_less_label" varchar;
  ALTER TABLE "_resume_v_locales" ADD COLUMN "version_cv_local_id" integer;
  ALTER TABLE "_resume_v_locales" ADD COLUMN "version_show_more_label" varchar;
  ALTER TABLE "_resume_v_locales" ADD COLUMN "version_show_less_label" varchar;
  ALTER TABLE "blog_locales" ADD COLUMN "share_on_linked_in_label" varchar;
  ALTER TABLE "blog_locales" ADD COLUMN "next_post_label" varchar;
  ALTER TABLE "blog_locales" ADD COLUMN "related_project_label" varchar;
  ALTER TABLE "_blog_v_locales" ADD COLUMN "version_share_on_linked_in_label" varchar;
  ALTER TABLE "_blog_v_locales" ADD COLUMN "version_next_post_label" varchar;
  ALTER TABLE "_blog_v_locales" ADD COLUMN "version_related_project_label" varchar;
  ALTER TABLE "project_page_locales" ADD COLUMN "learned_label" varchar;
  ALTER TABLE "project_page_locales" ADD COLUMN "quote_label" varchar;
  ALTER TABLE "project_page_locales" ADD COLUMN "related_post_label" varchar;
  ALTER TABLE "project_page_locales" ADD COLUMN "zoom_label" varchar;
  ALTER TABLE "project_page_locales" ADD COLUMN "close_label" varchar;
  ALTER TABLE "project_page_locales" ADD COLUMN "play_label" varchar;
  ALTER TABLE "project_page_locales" ADD COLUMN "pause_label" varchar;
  ALTER TABLE "_project_page_v_locales" ADD COLUMN "version_learned_label" varchar;
  ALTER TABLE "_project_page_v_locales" ADD COLUMN "version_quote_label" varchar;
  ALTER TABLE "_project_page_v_locales" ADD COLUMN "version_related_post_label" varchar;
  ALTER TABLE "_project_page_v_locales" ADD COLUMN "version_zoom_label" varchar;
  ALTER TABLE "_project_page_v_locales" ADD COLUMN "version_close_label" varchar;
  ALTER TABLE "_project_page_v_locales" ADD COLUMN "version_play_label" varchar;
  ALTER TABLE "_project_page_v_locales" ADD COLUMN "version_pause_label" varchar;
  ALTER TABLE "navigation_locales" ADD COLUMN "light_theme_label" varchar;
  ALTER TABLE "navigation_locales" ADD COLUMN "dark_theme_label" varchar;
  ALTER TABLE "_navigation_v_locales" ADD COLUMN "version_light_theme_label" varchar;
  ALTER TABLE "_navigation_v_locales" ADD COLUMN "version_dark_theme_label" varchar;
  ALTER TABLE "contact_form_locales" ADD COLUMN "message_hint" varchar;
  ALTER TABLE "contact_form_locales" ADD COLUMN "error_rate_limited" varchar;
  ALTER TABLE "contact_form_locales" ADD COLUMN "error_forbidden" varchar;
  ALTER TABLE "_contact_form_v_locales" ADD COLUMN "version_message_hint" varchar;
  ALTER TABLE "_contact_form_v_locales" ADD COLUMN "version_error_rate_limited" varchar;
  ALTER TABLE "_contact_form_v_locales" ADD COLUMN "version_error_forbidden" varchar;
  ALTER TABLE "projects_links" ADD CONSTRAINT "projects_links_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "projects_links_locales" ADD CONSTRAINT "projects_links_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."projects_links"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_projects_v_version_links" ADD CONSTRAINT "_projects_v_version_links_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_projects_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_projects_v_version_links_locales" ADD CONSTRAINT "_projects_v_version_links_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_projects_v_version_links"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pages_faq" ADD CONSTRAINT "pages_faq_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pages_faq_locales" ADD CONSTRAINT "pages_faq_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pages_faq"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pages_locales" ADD CONSTRAINT "pages_locales_meta_image_id_media_id_fk" FOREIGN KEY ("meta_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pages_locales" ADD CONSTRAINT "pages_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pages_rels" ADD CONSTRAINT "pages_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pages_rels" ADD CONSTRAINT "pages_rels_projects_fk" FOREIGN KEY ("projects_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_version_faq" ADD CONSTRAINT "_pages_v_version_faq_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pages_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_version_faq_locales" ADD CONSTRAINT "_pages_v_version_faq_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pages_v_version_faq"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v" ADD CONSTRAINT "_pages_v_parent_id_pages_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."pages"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v_locales" ADD CONSTRAINT "_pages_v_locales_version_meta_image_id_media_id_fk" FOREIGN KEY ("version_meta_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v_locales" ADD CONSTRAINT "_pages_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pages_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_rels" ADD CONSTRAINT "_pages_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_pages_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_rels" ADD CONSTRAINT "_pages_v_rels_projects_fk" FOREIGN KEY ("projects_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "projects_links_order_idx" ON "projects_links" USING btree ("_order");
  CREATE INDEX "projects_links_parent_id_idx" ON "projects_links" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "projects_links_locales_locale_parent_id_unique" ON "projects_links_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "projects_links_locales_parent_id_idx" ON "projects_links_locales" USING btree ("_parent_id");
  CREATE INDEX "_projects_v_version_links_order_idx" ON "_projects_v_version_links" USING btree ("_order");
  CREATE INDEX "_projects_v_version_links_parent_id_idx" ON "_projects_v_version_links" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "_projects_v_version_links_locales_locale_parent_id_unique" ON "_projects_v_version_links_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_projects_v_version_links_locales_parent_id_idx" ON "_projects_v_version_links_locales" USING btree ("_parent_id");
  CREATE INDEX "pages_faq_order_idx" ON "pages_faq" USING btree ("_order");
  CREATE INDEX "pages_faq_parent_id_idx" ON "pages_faq" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "pages_faq_locales_locale_parent_id_unique" ON "pages_faq_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "pages_faq_locales_parent_id_idx" ON "pages_faq_locales" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "pages_slug_idx" ON "pages" USING btree ("slug");
  CREATE INDEX "pages_updated_at_idx" ON "pages" USING btree ("updated_at");
  CREATE INDEX "pages_created_at_idx" ON "pages" USING btree ("created_at");
  CREATE INDEX "pages__status_idx" ON "pages" USING btree ("_status");
  CREATE INDEX "pages_meta_meta_image_idx" ON "pages_locales" USING btree ("meta_image_id","_locale");
  CREATE UNIQUE INDEX "pages_locales_locale_parent_id_unique" ON "pages_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "pages_locales_parent_id_idx" ON "pages_locales" USING btree ("_parent_id");
  CREATE INDEX "pages_rels_order_idx" ON "pages_rels" USING btree ("order");
  CREATE INDEX "pages_rels_parent_idx" ON "pages_rels" USING btree ("parent_id");
  CREATE INDEX "pages_rels_path_idx" ON "pages_rels" USING btree ("path");
  CREATE INDEX "pages_rels_projects_id_idx" ON "pages_rels" USING btree ("projects_id");
  CREATE INDEX "_pages_v_version_faq_order_idx" ON "_pages_v_version_faq" USING btree ("_order");
  CREATE INDEX "_pages_v_version_faq_parent_id_idx" ON "_pages_v_version_faq" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "_pages_v_version_faq_locales_locale_parent_id_unique" ON "_pages_v_version_faq_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_pages_v_version_faq_locales_parent_id_idx" ON "_pages_v_version_faq_locales" USING btree ("_parent_id");
  CREATE INDEX "_pages_v_parent_idx" ON "_pages_v" USING btree ("parent_id");
  CREATE INDEX "_pages_v_version_version_slug_idx" ON "_pages_v" USING btree ("version_slug");
  CREATE INDEX "_pages_v_version_version_updated_at_idx" ON "_pages_v" USING btree ("version_updated_at");
  CREATE INDEX "_pages_v_version_version_created_at_idx" ON "_pages_v" USING btree ("version_created_at");
  CREATE INDEX "_pages_v_version_version__status_idx" ON "_pages_v" USING btree ("version__status");
  CREATE INDEX "_pages_v_created_at_idx" ON "_pages_v" USING btree ("created_at");
  CREATE INDEX "_pages_v_updated_at_idx" ON "_pages_v" USING btree ("updated_at");
  CREATE INDEX "_pages_v_snapshot_idx" ON "_pages_v" USING btree ("snapshot");
  CREATE INDEX "_pages_v_published_locale_idx" ON "_pages_v" USING btree ("published_locale");
  CREATE INDEX "_pages_v_latest_idx" ON "_pages_v" USING btree ("latest");
  CREATE INDEX "_pages_v_version_meta_version_meta_image_idx" ON "_pages_v_locales" USING btree ("version_meta_image_id","_locale");
  CREATE UNIQUE INDEX "_pages_v_locales_locale_parent_id_unique" ON "_pages_v_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_pages_v_locales_parent_id_idx" ON "_pages_v_locales" USING btree ("_parent_id");
  CREATE INDEX "_pages_v_rels_order_idx" ON "_pages_v_rels" USING btree ("order");
  CREATE INDEX "_pages_v_rels_parent_idx" ON "_pages_v_rels" USING btree ("parent_id");
  CREATE INDEX "_pages_v_rels_path_idx" ON "_pages_v_rels" USING btree ("path");
  CREATE INDEX "_pages_v_rels_projects_id_idx" ON "_pages_v_rels" USING btree ("projects_id");
  ALTER TABLE "projects_contributions" ADD CONSTRAINT "projects_contributions_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "projects_contributions_locales" ADD CONSTRAINT "projects_contributions_locales_image_local_id_media_id_fk" FOREIGN KEY ("image_local_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "projects_screens_locales" ADD CONSTRAINT "projects_screens_locales_image_local_id_media_id_fk" FOREIGN KEY ("image_local_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "projects" ADD CONSTRAINT "projects_video_id_media_id_fk" FOREIGN KEY ("video_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "projects_locales" ADD CONSTRAINT "projects_locales_thumbnail_local_id_media_id_fk" FOREIGN KEY ("thumbnail_local_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_projects_v_version_contributions" ADD CONSTRAINT "_projects_v_version_contributions_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_projects_v_version_contributions_locales" ADD CONSTRAINT "_projects_v_version_contributions_locales_image_loc_e84752f5_fk" FOREIGN KEY ("image_local_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_projects_v_version_screens_locales" ADD CONSTRAINT "_projects_v_version_screens_locales_image_local_id_media_id_fk" FOREIGN KEY ("image_local_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_projects_v" ADD CONSTRAINT "_projects_v_version_video_id_media_id_fk" FOREIGN KEY ("version_video_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_projects_v_locales" ADD CONSTRAINT "_projects_v_locales_version_thumbnail_local_id_media_id_fk" FOREIGN KEY ("version_thumbnail_local_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "posts" ADD CONSTRAINT "posts_related_project_id_projects_id_fk" FOREIGN KEY ("related_project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_posts_v" ADD CONSTRAINT "_posts_v_version_related_project_id_projects_id_fk" FOREIGN KEY ("version_related_project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "testimonials" ADD CONSTRAINT "testimonials_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_testimonials_v" ADD CONSTRAINT "_testimonials_v_version_project_id_projects_id_fk" FOREIGN KEY ("version_project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_pages_fk" FOREIGN KEY ("pages_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "resume_locales" ADD CONSTRAINT "resume_locales_cv_local_id_media_id_fk" FOREIGN KEY ("cv_local_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_resume_v_locales" ADD CONSTRAINT "_resume_v_locales_version_cv_local_id_media_id_fk" FOREIGN KEY ("version_cv_local_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "projects_contributions_image_idx" ON "projects_contributions" USING btree ("image_id");
  CREATE INDEX "projects_contributions_image_local_idx" ON "projects_contributions_locales" USING btree ("image_local_id","_locale");
  CREATE INDEX "projects_screens_image_local_idx" ON "projects_screens_locales" USING btree ("image_local_id","_locale");
  CREATE INDEX "projects_video_idx" ON "projects" USING btree ("video_id");
  CREATE INDEX "projects_thumbnail_local_idx" ON "projects_locales" USING btree ("thumbnail_local_id","_locale");
  CREATE INDEX "_projects_v_version_contributions_image_idx" ON "_projects_v_version_contributions" USING btree ("image_id");
  CREATE INDEX "_projects_v_version_contributions_image_local_idx" ON "_projects_v_version_contributions_locales" USING btree ("image_local_id","_locale");
  CREATE INDEX "_projects_v_version_screens_image_local_idx" ON "_projects_v_version_screens_locales" USING btree ("image_local_id","_locale");
  CREATE INDEX "_projects_v_version_version_video_idx" ON "_projects_v" USING btree ("version_video_id");
  CREATE INDEX "_projects_v_version_version_thumbnail_local_idx" ON "_projects_v_locales" USING btree ("version_thumbnail_local_id","_locale");
  CREATE INDEX "posts_related_project_idx" ON "posts" USING btree ("related_project_id");
  CREATE INDEX "_posts_v_version_version_related_project_idx" ON "_posts_v" USING btree ("version_related_project_id");
  CREATE INDEX "testimonials_project_idx" ON "testimonials" USING btree ("project_id");
  CREATE INDEX "_testimonials_v_version_version_project_idx" ON "_testimonials_v" USING btree ("version_project_id");
  CREATE INDEX "payload_locked_documents_rels_pages_id_idx" ON "payload_locked_documents_rels" USING btree ("pages_id");
  CREATE INDEX "resume_cv_local_idx" ON "resume_locales" USING btree ("cv_local_id","_locale");
  CREATE INDEX "_resume_v_version_version_cv_local_idx" ON "_resume_v_locales" USING btree ("version_cv_local_id","_locale");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "projects_links" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "projects_links_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_projects_v_version_links" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_projects_v_version_links_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "pages_faq" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "pages_faq_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "pages" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "pages_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "pages_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_pages_v_version_faq" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_pages_v_version_faq_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_pages_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_pages_v_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_pages_v_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "projects_links" CASCADE;
  DROP TABLE "projects_links_locales" CASCADE;
  DROP TABLE "_projects_v_version_links" CASCADE;
  DROP TABLE "_projects_v_version_links_locales" CASCADE;
  DROP TABLE "pages_faq" CASCADE;
  DROP TABLE "pages_faq_locales" CASCADE;
  DROP TABLE "pages" CASCADE;
  DROP TABLE "pages_locales" CASCADE;
  DROP TABLE "pages_rels" CASCADE;
  DROP TABLE "_pages_v_version_faq" CASCADE;
  DROP TABLE "_pages_v_version_faq_locales" CASCADE;
  DROP TABLE "_pages_v" CASCADE;
  DROP TABLE "_pages_v_locales" CASCADE;
  DROP TABLE "_pages_v_rels" CASCADE;
  ALTER TABLE "projects_contributions" DROP CONSTRAINT "projects_contributions_image_id_media_id_fk";
  
  ALTER TABLE "projects_contributions_locales" DROP CONSTRAINT "projects_contributions_locales_image_local_id_media_id_fk";
  
  ALTER TABLE "projects_screens_locales" DROP CONSTRAINT "projects_screens_locales_image_local_id_media_id_fk";
  
  ALTER TABLE "projects" DROP CONSTRAINT "projects_video_id_media_id_fk";
  
  ALTER TABLE "projects_locales" DROP CONSTRAINT "projects_locales_thumbnail_local_id_media_id_fk";
  
  ALTER TABLE "_projects_v_version_contributions" DROP CONSTRAINT "_projects_v_version_contributions_image_id_media_id_fk";
  
  ALTER TABLE "_projects_v_version_contributions_locales" DROP CONSTRAINT "_projects_v_version_contributions_locales_image_loc_e84752f5_fk";
  
  ALTER TABLE "_projects_v_version_screens_locales" DROP CONSTRAINT "_projects_v_version_screens_locales_image_local_id_media_id_fk";
  
  ALTER TABLE "_projects_v" DROP CONSTRAINT "_projects_v_version_video_id_media_id_fk";
  
  ALTER TABLE "_projects_v_locales" DROP CONSTRAINT "_projects_v_locales_version_thumbnail_local_id_media_id_fk";
  
  ALTER TABLE "posts" DROP CONSTRAINT "posts_related_project_id_projects_id_fk";
  
  ALTER TABLE "_posts_v" DROP CONSTRAINT "_posts_v_version_related_project_id_projects_id_fk";
  
  ALTER TABLE "testimonials" DROP CONSTRAINT "testimonials_project_id_projects_id_fk";
  
  ALTER TABLE "_testimonials_v" DROP CONSTRAINT "_testimonials_v_version_project_id_projects_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_pages_fk";
  
  ALTER TABLE "resume_locales" DROP CONSTRAINT "resume_locales_cv_local_id_media_id_fk";
  
  ALTER TABLE "_resume_v_locales" DROP CONSTRAINT "_resume_v_locales_version_cv_local_id_media_id_fk";
  
  DROP INDEX "projects_contributions_image_idx";
  DROP INDEX "projects_contributions_image_local_idx";
  DROP INDEX "projects_screens_image_local_idx";
  DROP INDEX "projects_video_idx";
  DROP INDEX "projects_thumbnail_local_idx";
  DROP INDEX "_projects_v_version_contributions_image_idx";
  DROP INDEX "_projects_v_version_contributions_image_local_idx";
  DROP INDEX "_projects_v_version_screens_image_local_idx";
  DROP INDEX "_projects_v_version_version_video_idx";
  DROP INDEX "_projects_v_version_version_thumbnail_local_idx";
  DROP INDEX "posts_related_project_idx";
  DROP INDEX "_posts_v_version_version_related_project_idx";
  DROP INDEX "testimonials_project_idx";
  DROP INDEX "_testimonials_v_version_version_project_idx";
  DROP INDEX "payload_locked_documents_rels_pages_id_idx";
  DROP INDEX "resume_cv_local_idx";
  DROP INDEX "_resume_v_version_version_cv_local_idx";
  ALTER TABLE "projects_impact" DROP COLUMN "live";
  ALTER TABLE "projects_impact" DROP COLUMN "live_source";
  ALTER TABLE "projects_impact_locales" DROP COLUMN "live_sub";
  ALTER TABLE "projects_contributions" DROP COLUMN "image_id";
  ALTER TABLE "projects_contributions" DROP COLUMN "path";
  ALTER TABLE "projects_contributions_locales" DROP COLUMN "image_local_id";
  ALTER TABLE "projects_screens_locales" DROP COLUMN "image_local_id";
  ALTER TABLE "projects_screens_locales" DROP COLUMN "caption";
  ALTER TABLE "projects" DROP COLUMN "accent";
  ALTER TABLE "projects" DROP COLUMN "video_id";
  ALTER TABLE "projects_locales" DROP COLUMN "thumbnail_local_id";
  ALTER TABLE "projects_locales" DROP COLUMN "video_label";
  ALTER TABLE "projects_locales" DROP COLUMN "learned";
  ALTER TABLE "_projects_v_version_impact" DROP COLUMN "live";
  ALTER TABLE "_projects_v_version_impact" DROP COLUMN "live_source";
  ALTER TABLE "_projects_v_version_impact_locales" DROP COLUMN "live_sub";
  ALTER TABLE "_projects_v_version_contributions" DROP COLUMN "image_id";
  ALTER TABLE "_projects_v_version_contributions" DROP COLUMN "path";
  ALTER TABLE "_projects_v_version_contributions_locales" DROP COLUMN "image_local_id";
  ALTER TABLE "_projects_v_version_screens_locales" DROP COLUMN "image_local_id";
  ALTER TABLE "_projects_v_version_screens_locales" DROP COLUMN "caption";
  ALTER TABLE "_projects_v" DROP COLUMN "version_accent";
  ALTER TABLE "_projects_v" DROP COLUMN "version_video_id";
  ALTER TABLE "_projects_v_locales" DROP COLUMN "version_thumbnail_local_id";
  ALTER TABLE "_projects_v_locales" DROP COLUMN "version_video_label";
  ALTER TABLE "_projects_v_locales" DROP COLUMN "version_learned";
  ALTER TABLE "posts" DROP COLUMN "related_project_id";
  ALTER TABLE "_posts_v" DROP COLUMN "version_related_project_id";
  ALTER TABLE "experience" DROP COLUMN "href";
  ALTER TABLE "_experience_v" DROP COLUMN "version_href";
  ALTER TABLE "testimonials" DROP COLUMN "project_id";
  ALTER TABLE "_testimonials_v" DROP COLUMN "version_project_id";
  ALTER TABLE "services" DROP COLUMN "topic";
  ALTER TABLE "services_locales" DROP COLUMN "price";
  ALTER TABLE "services_locales" DROP COLUMN "cta_label";
  ALTER TABLE "_services_v" DROP COLUMN "version_topic";
  ALTER TABLE "_services_v_locales" DROP COLUMN "version_price";
  ALTER TABLE "_services_v_locales" DROP COLUMN "version_cta_label";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "pages_id";
  ALTER TABLE "home_now_items" DROP COLUMN "href";
  ALTER TABLE "home_now_items_locales" DROP COLUMN "detail";
  ALTER TABLE "home_more_items" DROP COLUMN "kind";
  ALTER TABLE "home_locales" DROP COLUMN "now_more_label";
  ALTER TABLE "home_locales" DROP COLUMN "now_updated";
  ALTER TABLE "home_locales" DROP COLUMN "more_client_label";
  ALTER TABLE "home_locales" DROP COLUMN "more_open_label";
  ALTER TABLE "_home_v_version_now_items" DROP COLUMN "href";
  ALTER TABLE "_home_v_version_now_items_locales" DROP COLUMN "detail";
  ALTER TABLE "_home_v_version_more_items" DROP COLUMN "kind";
  ALTER TABLE "_home_v_locales" DROP COLUMN "version_now_more_label";
  ALTER TABLE "_home_v_locales" DROP COLUMN "version_now_updated";
  ALTER TABLE "_home_v_locales" DROP COLUMN "version_more_client_label";
  ALTER TABLE "_home_v_locales" DROP COLUMN "version_more_open_label";
  ALTER TABLE "resume_locales" DROP COLUMN "cv_local_id";
  ALTER TABLE "resume_locales" DROP COLUMN "show_more_label";
  ALTER TABLE "resume_locales" DROP COLUMN "show_less_label";
  ALTER TABLE "_resume_v_locales" DROP COLUMN "version_cv_local_id";
  ALTER TABLE "_resume_v_locales" DROP COLUMN "version_show_more_label";
  ALTER TABLE "_resume_v_locales" DROP COLUMN "version_show_less_label";
  ALTER TABLE "blog_locales" DROP COLUMN "share_on_linked_in_label";
  ALTER TABLE "blog_locales" DROP COLUMN "next_post_label";
  ALTER TABLE "blog_locales" DROP COLUMN "related_project_label";
  ALTER TABLE "_blog_v_locales" DROP COLUMN "version_share_on_linked_in_label";
  ALTER TABLE "_blog_v_locales" DROP COLUMN "version_next_post_label";
  ALTER TABLE "_blog_v_locales" DROP COLUMN "version_related_project_label";
  ALTER TABLE "project_page_locales" DROP COLUMN "learned_label";
  ALTER TABLE "project_page_locales" DROP COLUMN "quote_label";
  ALTER TABLE "project_page_locales" DROP COLUMN "related_post_label";
  ALTER TABLE "project_page_locales" DROP COLUMN "zoom_label";
  ALTER TABLE "project_page_locales" DROP COLUMN "close_label";
  ALTER TABLE "project_page_locales" DROP COLUMN "play_label";
  ALTER TABLE "project_page_locales" DROP COLUMN "pause_label";
  ALTER TABLE "_project_page_v_locales" DROP COLUMN "version_learned_label";
  ALTER TABLE "_project_page_v_locales" DROP COLUMN "version_quote_label";
  ALTER TABLE "_project_page_v_locales" DROP COLUMN "version_related_post_label";
  ALTER TABLE "_project_page_v_locales" DROP COLUMN "version_zoom_label";
  ALTER TABLE "_project_page_v_locales" DROP COLUMN "version_close_label";
  ALTER TABLE "_project_page_v_locales" DROP COLUMN "version_play_label";
  ALTER TABLE "_project_page_v_locales" DROP COLUMN "version_pause_label";
  ALTER TABLE "navigation_locales" DROP COLUMN "light_theme_label";
  ALTER TABLE "navigation_locales" DROP COLUMN "dark_theme_label";
  ALTER TABLE "_navigation_v_locales" DROP COLUMN "version_light_theme_label";
  ALTER TABLE "_navigation_v_locales" DROP COLUMN "version_dark_theme_label";
  ALTER TABLE "contact_form_locales" DROP COLUMN "message_hint";
  ALTER TABLE "contact_form_locales" DROP COLUMN "error_rate_limited";
  ALTER TABLE "contact_form_locales" DROP COLUMN "error_forbidden";
  ALTER TABLE "_contact_form_v_locales" DROP COLUMN "version_message_hint";
  ALTER TABLE "_contact_form_v_locales" DROP COLUMN "version_error_rate_limited";
  ALTER TABLE "_contact_form_v_locales" DROP COLUMN "version_error_forbidden";
  DROP TYPE "public"."enum_projects_impact_live";
  DROP TYPE "public"."enum__projects_v_version_impact_live";
  DROP TYPE "public"."enum_pages_language";
  DROP TYPE "public"."enum_pages_status";
  DROP TYPE "public"."enum__pages_v_version_language";
  DROP TYPE "public"."enum__pages_v_version_status";
  DROP TYPE "public"."enum__pages_v_published_locale";
  DROP TYPE "public"."enum_home_more_items_kind";
  DROP TYPE "public"."enum__home_v_version_more_items_kind";`)
}
