# ADR 001: Monorepo and API foundations

- Status: accepted
- Date: 2026-12-13

## Context

LABOUTIK needs a typed web storefront and a separately deployable backend while keeping shared domain contracts in one repository.

## Decision

Use pnpm workspaces with `apps/web` for Next.js, `apps/api` for NestJS, and `packages/shared` for framework-independent TypeScript contracts. PostgreSQL and Redis run locally through Docker Compose. The API starts with a versioned health endpoint and generated OpenAPI documentation; database-backed modules are introduced in the next implementation stage.

## Consequences

The storefront remains independently runnable and the API can be developed alongside it. Local development requires Node.js and pnpm; PostgreSQL and Redis require Docker only when database-backed features are introduced.
