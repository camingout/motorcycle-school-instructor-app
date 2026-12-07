CREATE TABLE "google_oauth_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"instructor_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"state_hash" text NOT NULL,
	"code_verifier_ciphertext" text NOT NULL,
	"encryption_key_version" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "google_oauth_transactions_state_hash_key" UNIQUE("state_hash"),
	CONSTRAINT "google_oauth_transactions_state_hash_check" CHECK (length("google_oauth_transactions"."state_hash") = 64 and "google_oauth_transactions"."state_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "google_oauth_transactions_encryption_key_version_check" CHECK ("google_oauth_transactions"."encryption_key_version" ~ '^[0-9]+$')
);
--> statement-breakpoint
ALTER TABLE "google_oauth_transactions" ADD CONSTRAINT "google_oauth_transactions_organization_id_instructor_id_fkey" FOREIGN KEY ("organization_id","instructor_id") REFERENCES "public"."instructors"("organization_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "google_oauth_transactions" ADD CONSTRAINT "google_oauth_transactions_organization_id_user_id_fkey" FOREIGN KEY ("organization_id","user_id") REFERENCES "public"."organization_members"("organization_id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_google_oauth_transactions_expires_at" ON "google_oauth_transactions" USING btree ("expires_at");
