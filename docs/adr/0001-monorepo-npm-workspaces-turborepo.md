# 0001: Monorepo with npm workspaces and Turborepo

**Status:** Accepted, 2026-10-19

## Context
Aangan has one web app today (residents, committee, guard, platform admin and Civic Mode as route groups) and will add a Capacitor mobile shell. Logic such as the AI gateway, payments, notifications and the design system must be shared between them and tested on its own.

## Decision
- One repository with `apps/*` (deployables) and `packages/*` (shared code), using **npm workspaces**.
- **Turborepo** runs `lint`, `typecheck`, `test` and `build` across workspaces with caching.
- Workspace packages ship TypeScript source; `apps/web` compiles them through `transpilePackages`. No separate build step per package.
- npm instead of pnpm: npm is already installed with Node, needs no global tooling on Windows, and works the same locally, in CI and in the Docker image.

## Consequences
- One `package-lock.json` at the root; run installs from the root only.
- A package is just a folder with a `package.json` and `src/index.ts`. Adding one is cheap.
- Switching to pnpm later is mechanical (workspace protocol + lockfile) if install speed or strictness becomes a problem.
