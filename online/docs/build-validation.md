# Build validation

The online app CI runs a clean npm install from the committed lockfile, TypeScript checking, and a Next.js production build. The build uses placeholder OAuth environment values only; it does not connect to Neon or execute migrations.
