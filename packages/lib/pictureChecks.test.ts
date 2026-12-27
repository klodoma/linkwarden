import Jimp from "jimp";
import { describe, expect, it } from "vitest";
import {
  isNearlyOneColour,
  isScreenshot,
  jpegSize,
  pictureHash,
} from "./pictureChecks";

// A picture of `background` with a rectangle of `colour` on it
const picture = async (
  width: number,
  height: number,
  background: number,
  drawn?: { x: number; y: number; w: number; h: number; colour: number }
) => {
  const image = new Jimp(width, height, background);
  if (drawn)
    image.composite(new Jimp(drawn.w, drawn.h, drawn.colour), drawn.x, drawn.y);
  return image.quality(80).getBufferAsync(Jimp.MIME_JPEG);
};

const WHITE = 0xffffffff;
const BLACK = 0x000000ff;

describe("jpegSize", () => {
  it("reads the size from the header", async () => {
    expect(jpegSize(await picture(320, 180, WHITE))).toEqual({
      width: 320,
      height: 180,
    });
  });

  it("gives nothing for what isn't a JPEG", async () => {
    const png = await new Jimp(10, 10, WHITE).getBufferAsync(Jimp.MIME_PNG);
    expect(jpegSize(png)).toBeNull();
    expect(jpegSize(Buffer.from("File not found."))).toBeNull();
    expect(jpegSize(Buffer.alloc(0))).toBeNull();
    // Cut off before the size
    expect(jpegSize((await picture(10, 10, WHITE)).subarray(0, 30))).toBeNull();
  });
});

describe("isScreenshot", () => {
  it("goes by the size of the archiver's window", async () => {
    expect(isScreenshot(await picture(1280, 720, WHITE))).toBe(true);
    expect(isScreenshot(await picture(1000, 563, WHITE))).toBe(false);
  });
});

describe("isNearlyOneColour", () => {
  it.each([
    ["a blank page", WHITE, undefined],
    ["a dark blank page", BLACK, undefined],
    [
      "a loading page with a logo",
      BLACK,
      { x: 615, y: 335, w: 50, h: 50, colour: WHITE },
    ],
  ])("is true for %s", async (_, background, drawn) => {
    expect(
      await isNearlyOneColour(await picture(1280, 720, background, drawn))
    ).toBe(true);
  });

  it("is false for a page with a few lines on it", async () => {
    expect(
      await isNearlyOneColour(
        await picture(1280, 720, WHITE, {
          x: 100,
          y: 100,
          w: 500,
          h: 30,
          colour: BLACK,
        })
      )
    ).toBe(false);
  });

  it("is false for a picture it can't read", async () => {
    expect(await isNearlyOneColour(Buffer.from("not a picture"))).toBe(false);
  });
});

describe("pictureHash", () => {
  it("is the same for the same picture only", async () => {
    const white = await picture(20, 20, WHITE);
    expect(pictureHash(Buffer.from(white))).toBe(pictureHash(white));
    expect(pictureHash(await picture(20, 20, BLACK))).not.toBe(
      pictureHash(white)
    );
  });
});
