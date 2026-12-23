import path from "path";
import { afterEach, expect, it, vi } from "vitest";
import withPrototype from "./nextConfig";

const web = path.resolve(__dirname, "..");

// Records what the build would swap, without a webpack
class Replace {
  constructor(
    public pattern: RegExp,
    public target: string | ((resource: any) => void)
  ) {}
}

const build = (prototype: string) => {
  vi.stubEnv("PROTOTYPE", prototype);
  const config = withPrototype({ webpack: (c: any) => c });
  const { plugins } = config.webpack(
    { plugins: [] },
    { webpack: { NormalModuleReplacementPlugin: Replace } }
  );
  const swapped = (module: string) =>
    plugins
      .filter((p: Replace) => p.pattern.test(module))
      .map((p: Replace) =>
        typeof p.target === "string" ? path.basename(p.target) : "function"
      );

  return { config, swapped };
};

afterEach(() => vi.unstubAllEnvs());

it("leaves the prototype out of a normal build", () => {
  const { config, swapped } = build("");

  expect(config.redirects).toBeUndefined();
  expect(swapped(`${web}/pages/proto/components.tsx`)).toEqual([
    "NotFound.tsx",
  ]);
  expect(swapped(`${web}/pages/api/v1/links/index.ts`)).toEqual([]);
  expect(swapped("@linkwarden/prisma")).toEqual([]);
  expect(swapped("@/layouts/AuthRedirect")).toEqual([]);
});

it("takes the API, the database and the session out of a prototype", () => {
  const { swapped } = build("true");

  expect(swapped(`${web}/pages/proto/components.tsx`)).toEqual([]);
  expect(swapped(`${web}/pages/api/v1/links/index.ts`)).toEqual(["apiStub.ts"]);
  expect(swapped(`${web}/pages/api/v1/auth/[...all].ts`)).toEqual([
    "apiStub.ts",
  ]);
  expect(swapped("@linkwarden/prisma")).toEqual(["noDatabase.ts"]);
  expect(swapped("@linkwarden/prisma/client")).toEqual([]);
  expect(swapped("@/lib/api/getTokenFromRequest")).toEqual(["noSession.ts"]);
  expect(swapped("@/lib/client/getServerSideProps")).toEqual([
    "getServerSideProps.ts",
  ]);
});
