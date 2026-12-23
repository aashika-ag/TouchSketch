// Shrinks big phone photos before upload so they fit the 2 MB limit, and turns anything
// the browser can decode (including HEIC on Safari) into a JPEG the server accepts.
// The server re-checks the real bytes, so this is for convenience, not security.

const MAX_BYTES = 1_800_000;

function canvasToBlob(c: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => c.toBlob(resolve, "image/jpeg", quality));
}

export async function prepareImage(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("That file couldn't be read as a picture. Use a PNG or JPEG.");
  }
  const longSide = Math.max(bitmap.width, bitmap.height);
  const okType = file.type === "image/png" || file.type === "image/jpeg";
  if (okType && file.size <= MAX_BYTES && longSide <= 2000) {
    bitmap.close();
    return file;
  }
  for (const [side, quality] of [[1600, 0.88], [1600, 0.72], [1200, 0.7], [900, 0.65]] as const) {
    const scale = Math.min(1, side / longSide);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) break;
    ctx.fillStyle = "#fff"; // transparent PNGs would turn black as JPEG
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await canvasToBlob(canvas, quality);
    if (blob && blob.size <= MAX_BYTES) {
      bitmap.close();
      return blob;
    }
  }
  bitmap.close();
  throw new Error("That picture is too large to upload even after shrinking. Try a smaller one.");
}
