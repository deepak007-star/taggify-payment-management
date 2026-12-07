CREATE TABLE "campaign_pages" (
	"campaign_id" uuid NOT NULL,
	"page_id" uuid NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "campaign_pages_campaign_id_page_id_pk" PRIMARY KEY("campaign_id","page_id")
);
--> statement-breakpoint
ALTER TABLE "campaign_pages" ADD CONSTRAINT "campaign_pages_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_pages" ADD CONSTRAINT "campaign_pages_page_id_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."pages"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaign_pages_page_idx" ON "campaign_pages" USING btree ("page_id");--> statement-breakpoint
-- Every existing campaign keeps its one page as its first (and only) page.
INSERT INTO "campaign_pages" ("campaign_id", "page_id", "position")
SELECT "id", "page_id", 0 FROM "campaigns"
ON CONFLICT DO NOTHING;