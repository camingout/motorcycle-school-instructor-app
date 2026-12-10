import { defineConfig } from "drizzle-kit";

export default defineConfig({
  out: "./drizzle-introspection",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.NEON_DATABASE_URL_TEST!,
  },
  strict: true,
  verbose: true,
});
