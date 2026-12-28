import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFile } from "./createFile";

vi.mock("./s3Client", () => ({ default: null }));

const filePath = "archives/1/2.pdf";
let folder: string;

describe("createFile", () => {
  beforeEach(async () => {
    folder = await fs.mkdtemp(path.join(os.tmpdir(), "create-file-"));
    // Taken from the project's folder, two up from where the app runs
    vi.stubEnv(
      "STORAGE_FOLDER",
      path.relative(path.join(process.cwd(), "../.."), folder)
    );
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    await fs.rm(folder, { recursive: true, force: true });
  });

  it("replaces a file, and leaves nothing else beside it", async () => {
    await createFile({ filePath, data: "before" });

    expect(await createFile({ filePath, data: "after" })).toBe(true);

    expect(await fs.readFile(path.join(folder, filePath), "utf8")).toBe(
      "after"
    );
    expect(await fs.readdir(path.join(folder, "archives/1"))).toEqual([
      "2.pdf",
    ]);
  });

  it("keeps the old file whole when writing the new one is cut short", async () => {
    await createFile({ filePath, data: "before" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { writeFile } = fs;
    vi.spyOn(fs, "writeFile").mockImplementation(async (file) => {
      await writeFile(file, "aft");
      throw new Error("ENOSPC: no space left on device");
    });

    expect(await createFile({ filePath, data: "after" })).toBe(false);

    expect(await fs.readFile(path.join(folder, filePath), "utf8")).toBe(
      "before"
    );
    expect(await fs.readdir(path.join(folder, "archives/1"))).toEqual([
      "2.pdf",
    ]);
  });
});
