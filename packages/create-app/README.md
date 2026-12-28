# @dovetail-dev/create-app

One command to scaffold a Dovetail host app (portal or ops):

```bash
npm create @dovetail-dev/app my-app -- --target portal
# or
pnpm create @dovetail-dev/app my-app --target ops
```

Options: `--target portal|ops` (default: interactive menu), `--port <n>`, `--dir <path>`.

The generated project declares its dashboard package as a dependency — install to assemble. Requires a GitHub Packages `read:packages` PAT configured once:

```bash
pnpm config set //npm.pkg.github.com/:_authToken <PAT>
```

Full docs: `apps/docs` in the [dovetail-dev/dovetail-dev](https://github.com/dovetail-dev/dovetail-dev) repo.
