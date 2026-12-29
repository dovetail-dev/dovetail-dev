# @dovetail-dev/create-app

One command to scaffold a Dovetail host app (portal or ops), pre-wired as a pnpm workspace with a local business package you can edit immediately:

```bash
npm create @dovetail-dev/app my-app -- --target portal
# or
pnpm create @dovetail-dev/app my-app --target ops
```

Options: `--target portal|ops` (default: interactive menu), `--port <n>`, `--dir <path>`.

## What you get

```
my-app/
├── package.json            # host + workspace root; depends on the local package via workspace:*
├── pnpm-workspace.yaml     # packages: ['packages/*']
├── vite.config.ts          # dovetailPreset + /api proxy
├── src/main.tsx            # DovetailApp bootstrap only — no business pages here
└── packages/
    └── portal-demo/        # local workspace package: dovetail.package=true
        ├── package.json    # targets + permissions (must match backend menu permission codes)
        └── src/
            ├── manifest.ts # permission code -> page component
            ├── views.tsx
            └── pages/welcome/WelcomePage.tsx
```

Pages go in `packages/<your-domain>/src/pages/<feature>/`. The build-time plugin only discovers packages that declare `dovetail.package`, so host `src/` is intentionally just the bootstrap shell. The demo page ships with permission code `demo:welcome:list` (portal) / `ops:demo:welcome:list` (ops); register that code and a menu in the backend to see it in the sidebar after login.

Requires a GitHub Packages `read:packages` PAT configured once:

```bash
pnpm config set //npm.pkg.github.com/:_authToken <PAT>
```

Full docs: `apps/docs` in the [dovetail-dev/dovetail-dev](https://github.com/dovetail-dev/dovetail-dev) repo.
