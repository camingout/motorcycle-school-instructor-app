# Online app CI validation

The `Validate Instructor Pro Online` workflow bootstraps `package-lock.json` when needed, installs dependencies with `npm ci`, runs `npm run typecheck`, and creates a production Next.js build using placeholder OAuth values. CI credentials are not production secrets and no database connection or migration is used.
