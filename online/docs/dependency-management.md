# Dependency management

The online app uses npm. Commit `package-lock.json` alongside `package.json` and install with `npm ci` in CI and clean environments. Update dependencies deliberately with npm, review the lockfile diff, then run `npm run typecheck` and `npm run build`.
