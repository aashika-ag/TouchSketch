import { LIMITS } from "../shared/schema.js";

export interface ImageInfo {
  type: "png" | "jpeg";
  mediaType: "image/png" | "image/jpeg";
  ext: "png" | "jpg";
  width: number;
  height: number;
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const be32 = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const be16 = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];

/**
 * Identify a PNG or JPEG from its actual bytes (never trust the filename or the
 * Content-Type the browser sent) and read its pixel size without decoding it.
 */
export function sniffImage(b: Uint8Array): ImageInfo | null {
  if (b.length > 24 && PNG_SIG.every((v, i) => b[i] === v) && String.fromCharCode(...b.subarray(12, 16)) === "IHDR") {
    return { type: "png", mediaType: "image/png", ext: "png", width: be32(b, 16), height: be32(b, 20) };
  }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 3 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const marker = b[i + 1];
      if (marker === 0xff) { i++; continue; } // fill byte
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
      if (marker === 0xd9) return null; // end of image before any frame header
      const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isSof) {
        if (i + 9 > b.length) return null;
        return { type: "jpeg", mediaType: "image/jpeg", ext: "jpg", height: be16(b, i + 5), width: be16(b, i + 7) };
      }
      i += 2 + be16(b, i + 2);
    }
  }
  return null;
}

/** Problem with the picture's size, or null if fine. */
export function imageSizeProblem(info: ImageInfo): string | null {
  const { width, height } = info;
  if (!width || !height) return "The image has no size.";
  if (width < 100 || height < 100) return "The image is too small (at least 100 px on each side).";
  if (width > LIMITS.IMAGE_MAX_SIDE_PX || height > LIMITS.IMAGE_MAX_SIDE_PX) {
    return `The image is too large (at most ${LIMITS.IMAGE_MAX_SIDE_PX} px on each side).`;
  }
  const ratio = width / height;
  if (ratio > 4 || ratio < 0.25) return "The image is too narrow. Crop it closer to a square or a page.";
  return null;
}
