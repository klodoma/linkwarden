import { afterEach, beforeEach, expect, it, vi } from "vitest";

const launchBrowser = vi.hoisted(() => vi.fn());
const archiveHandler = vi.hoisted(() => vi.fn());

vi.mock("../lib/browser", () => ({ launchBrowser }));
vi.mock("../lib/archiveHandler", () => ({ default: archiveHandler }));
vi.mock("../lib/getLinkBatchFairly", () => ({
  default: vi.fn(async () => [
    { id: 1, url: "https://example.com", collection: { ownerId: 1 } },
  ]),
}));
vi.mock("../lib/countUnprocessedBillableLinks", () => ({
  countUnprocessedBillableLinks: vi.fn(async () => 0),
}));
// The worker loops for ever, so the wait after the first batch ends it here
vi.mock("@linkwarden/lib/utils", () => ({
  delay: vi.fn(async () => {
    throw new Error("end of the first round");
  }),
}));

async function runOneRound() {
  vi.resetModules();
  const { linkProcessing } = await import("./linkProcessing");
  await expect(linkProcessing()).rejects.toThrow("end of the first round");
}

beforeEach(() => {
  vi.stubEnv("DISABLE_BROWSER", undefined);
  vi.stubEnv("DISABLE_PRESERVATION", undefined);
  vi.stubEnv("BROWSER_LIFECYCLE", undefined);
  vi.spyOn(console, "log").mockImplementation(() => {});
  launchBrowser.mockResolvedValue({ isConnected: () => true });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it.each(["DISABLE_BROWSER", "DISABLE_PRESERVATION"])(
  "handles links without launching a browser when %s is set",
  async (name) => {
    vi.stubEnv(name, "true");

    await runOneRound();

    expect(launchBrowser).not.toHaveBeenCalled();
    expect(archiveHandler).toHaveBeenCalledWith(
      expect.objectContaining({ id: 1 }),
      null
    );
  }
);

it.each(["on-demand", "persistent"])(
  "launches a browser otherwise (%s)",
  async (lifecycle) => {
    vi.stubEnv("BROWSER_LIFECYCLE", lifecycle);

    await runOneRound();

    expect(launchBrowser).toHaveBeenCalledTimes(1);
    expect(archiveHandler).toHaveBeenCalledWith(
      expect.objectContaining({ id: 1 }),
      await launchBrowser.mock.results[0].value
    );
  }
);
