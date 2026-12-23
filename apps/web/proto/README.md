# The prototype

Linkwarden's real interface on made-up bookmarks, to look at a change before it
is built. It has no sign-in, keeps nothing, and cannot reach real data.

- `/proto` opens the app. The bar on top switches between scenes (normal, empty,
  loading, error, long names) and between light and dark.
- `/proto/<page>?scene=<id>` opens one page in one scene, such as
  `/proto/links/pinned?scene=long`. Add `&theme=dark` for the dark theme.
- `/proto/components` shows the parts of the interface in their states, in both
  themes. `/proto/components#forms` opens on one section, and
  `/proto/components?dialog=new-link&theme=dark` with one dialog open.

## Running it

It is a separate build of the web app, turned on by `PROTOTYPE=true`. It needs no
database, no `.env` and no worker.

```bash
yarn install && yarn prisma:generate
cd apps/web
PROTOTYPE=true yarn next build   # or, while working on it: PROTOTYPE=true yarn next dev
PROTOTYPE=true yarn next start -H 127.0.0.1 -p 3000
```

It writes to `.next` like any other build, so build again without the setting
before starting Linkwarden itself from the same folder.

Any other build answers 404 to `/proto/components` and has none of the rest.

## How it works

| File                                                                   | What it does                                                                                                                                                                                      |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nextConfig.js`                                                        | Wraps `next.config.js`. With the setting on, swaps every API route, the database client and the server's session lookup for the stand-ins below. With it off, swaps `pages/proto/` for a 404 page |
| `apiStub.ts`, `noDatabase.ts`, `noSession.ts`, `getServerSideProps.ts` | The stand-ins on the server. The only thing the API still answers is made-up preview pictures                                                                                                     |
| `install.ts`                                                           | Replaces the browser's `fetch` before the app starts. No request reaches an API route or another site                                                                                             |
| `server.ts`                                                            | Answers what the app reads and writes, from a copy of the scene kept in the page                                                                                                                  |
| `scenes.ts`, `world.ts`                                                | The scenes and their made-up data. Every address is under `.example`                                                                                                                              |
| `Shell.tsx`, `ProtoBar.tsx`                                            | The bar, around the app                                                                                                                                                                           |
| `Catalogue.tsx`, `dialogs.tsx`                                         | `/proto/components`                                                                                                                                                                               |

## Keeping it current

- A changed or new component: update its entry in `Catalogue.tsx` or
  `dialogs.tsx`, or add one.
- A changed or new API read: update its answer in `server.ts`. Until it has one,
  the app shows "Not in the prototype" with the address it asked.
- Made-up data only. This repository is public.

## Tests

`proto/*.test.ts` run with the unit tests. The browser tests open every scene
and every dialog, and fail if the page asks for anything outside the prototype.
With the prototype running:

```bash
PROTO_URL=http://127.0.0.1:3000 yarn workspace @linkwarden/web playwright test -c proto/playwright.config.ts
```
