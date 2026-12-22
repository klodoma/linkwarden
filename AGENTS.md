# Linkwarden (fork): rules for agents

`klodoma/linkwarden` is the owner's fork of `linkwarden/linkwarden`, a bookmark manager.
**This repository is public.** Commits, pull requests and files here carry no server names,
paths, internal URLs, ports or secrets. Those live in the private `hosting` repository.

In the owner's workspace, read the shared core rules (`.agents/core.md` at the workspace root)
after this file. They are written for GitLab; where they differ from this file, this file wins.

## Layout

A Yarn 4 monorepo, its version pinned in `package.json`; CI runs Node 20.

| Folder                                          | What it is                                           |
| ----------------------------------------------- | ---------------------------------------------------- |
| `apps/web`                                      | The Next.js app: pages, API routes, Playwright tests |
| `apps/worker`                                   | The background worker (archiving, indexing)          |
| `apps/mobile`, `apps/extension`                 | The mobile app and the browser extension             |
| `packages/prisma`                               | The database schema and its migrations               |
| `packages/lib`, `filesystem`, `router`, `types` | Code the apps share                                  |

## Run and check

Settings come from a `.env` made from `.env.sample`; never commit it.

| Step                         | Command                                            |
| ---------------------------- | -------------------------------------------------- |
| Install                      | `corepack enable`, then `yarn install --immutable` |
| Generate the database client | `yarn prisma:generate`                             |
| Apply migrations             | `yarn prisma:deploy`                               |
| Run web and worker           | `yarn concurrently:dev`                            |
| Unit tests                   | `yarn vitest run`                                  |
| Lint the web app             | `yarn workspace @linkwarden/web lint`              |
| Type-check the worker        | `yarn workspace @linkwarden/worker typecheck`      |

Before a push, run the ones that cover the change, and format only the files you changed.
`yarn format` rewrites whole workspaces and makes merges from upstream harder. The Playwright
tests run in GitHub Actions on every pull request.

## The running copy

A dev copy runs on the owner's server, described in the `hosting` repository
(`docs/services-and-ports.md`, "linkwarden"). **It holds the owner's real bookmarks.**

- Never reset, reseed or delete its database, files or volumes, and never run
  `docker compose down -v` or `yarn prisma:dev` against it.
- Its image is built from a commit, so merging deploys nothing. Updating, restarting or
  migrating it needs the owner's go-ahead.

## Branches and pull requests

- Branch from `main` as `<prefix>/<task number>-<slug>`, unless the task names another base.
  Never commit to `main`.
- Use `gh`, not `glab`, and only on this fork: pass `--repo klodoma/linkwarden` to every
  `gh pr` command, because `gh` may otherwise pick the upstream repository. Never open a pull
  request, issue or comment on `linkwarden/linkwarden` unless the owner asks for that one.
- Fill in `.github/pull_request_template.md`, its AI section included. Tick only what was
  done; the boxes that say a person reviewed the code are the owner's.
- "Check pull request source branch" fails on every pull request into `main` that does not
  come from a branch named `dev`. That is upstream's rule and does not block a merge here.
  Any other failing check does.
- **Merge only on the owner's `MERGE <n>` for that pull request**, at the commit they saw:
  `gh pr merge <n> --repo klodoma/linkwarden --merge --match-head-commit <full sha>`.
- The GitLab review bot does not work here, so `AR`, `AF`, `ARM`, `AFM` and `MRFM` do not
  apply. Review your own diff before asking for a merge.
- Never push a tag: every tag publishes a container image.

## The board

The board is on for this repository, as project `linkwarden`. The shared board rules apply,
with these differences, since the board does not link GitHub:

- Put the pull request's URL in a note (`tk note`), not in `mr=`.
- Close a task with `tk done <ref> --note "<result, pull request URL>"`, after the merge.
