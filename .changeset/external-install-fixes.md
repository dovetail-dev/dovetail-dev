---
'@dovetail-dev/core': patch
'@dovetail-dev/create-app': patch
---

core: declare @vitejs/plugin-react as a real dependency so the dovetailPreset works outside the monorepo (was masked by workspace hoisting); create-app: stop writing an authToken line into project .npmrc (pnpm refuses to expand env-var credentials in project-level files) and document user-level `pnpm config set` instead
