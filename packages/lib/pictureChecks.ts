import crypto from "crypto";
import Jimp from "jimp";

/**
 * The size of the archiver's window, and so of a preview that is a screenshot
 * of the page. No other preview is this wide: generatePreview stops at 1000.
 */
export const SCREENSHOT_SIZE = { width: 1280, height: 720 };

// The same picture, byte for byte
export const pictureHash = (picture: Buffer) =>
  crypto.createHash("sha256").update(new Uint8Array(picture)).digest("hex");

/** The size of a JPEG, read from its header. */
export function jpegSize(picture: Buffer) {
  if (picture.length < 4 || picture.readUInt16BE(0) !== 0xffd8) return null;

  let position = 2;

  while (position + 9 <= picture.length) {
    if (picture[position] !== 0xff) return null;
    const marker = picture[position + 1];

    // Fill bytes before a marker
    if (marker === 0xff) {
      position++;
      continue;
    }

    // A frame header, which C4, C8 and CC in the same range are not
    if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      ![0xc4, 0xc8, 0xcc].includes(marker)
    ) {
      return {
        width: picture.readUInt16BE(position + 7),
        height: picture.readUInt16BE(position + 5),
      };
    }

    position += 2 + picture.readUInt16BE(position + 2);
  }

  return null;
}

/** Whether a preview is a screenshot of the page rather than a picture of it. */
export function isScreenshot(picture: Buffer) {
  const size = jpegSize(picture);
  return (
    size?.width === SCREENSHOT_SIZE.width &&
    size.height === SCREENSHOT_SIZE.height
  );
}

// A loading page is one colour but for a logo or a spinner, which covers less
// of the window than this. A single line of text covers more.
const MIN_DRAWN_SHARE = 0.004;
// How far apart two colours have to be, of 255, to count as different. JPEG
// moves them by a few.
const COLOUR_DISTANCE = 24;

/**
 * Whether a picture is nearly all one colour, as a blank or loading page is.
 * One that can't be read isn't.
 */
export async function isNearlyOneColour(picture: Buffer) {
  try {
    const image = await Jimp.read(picture);
    const { data, width, height } = image.bitmap;

    // Every fourth pixel both ways is plenty to go by
    const pixels: number[] = [];
    for (let y = 0; y < height; y += 4)
      for (let x = 0; x < width; x += 4) pixels.push((y * width + x) * 4);

    const counts = new Map<number, number>();
    let background = 0;

    for (const i of pixels) {
      const colour =
        ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
      const count = (counts.get(colour) ?? 0) + 1;
      counts.set(colour, count);
      if (count > (counts.get(background) ?? 0)) background = colour;
    }

    // The middle of the most common colour's sixteenth of the range
    const base = [background >> 8, (background >> 4) & 15, background & 15].map(
      (part) => part * 16 + 8
    );

    const drawn = pixels.filter((i) =>
      base.some((part, n) => Math.abs(data[i + n] - part) > COLOUR_DISTANCE)
    ).length;

    return drawn / pixels.length < MIN_DRAWN_SHARE;
  } catch {
    return false;
  }
}
