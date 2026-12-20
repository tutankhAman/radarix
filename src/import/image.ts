import { ImportError } from "./text-buffer";

// Keep one review frame under 14 MB of raw RGBA pixels, even on a high-DPI display.
export function imageScale(width: number, height: number) {
  if (!Number.isFinite(width * height) || width <= 0 || height <= 0)
    throw new ImportError("Invalid image dimensions. Export a fresh copy.");
  return Math.min(
    2200 / Math.max(width, height),
    Math.sqrt(3_500_000 / (width * height)),
  );
}
export async function jpegFrame(
  width: number,
  height: number,
  paint: (context: CanvasRenderingContext2D) => void | Promise<void>,
) {
  const canvas = document.createElement("canvas");
  try {
    canvas.width = Math.max(1, Math.floor(width));
    canvas.height = Math.max(1, Math.floor(height));
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx)
      throw new ImportError("Could not prepare the image. Try a smaller copy.");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await paint(ctx);
    for (const quality of [0.91, 0.8, 0.65]) {
      const image = canvas.toDataURL("image/jpeg", quality);
      if (
        image.startsWith("data:image/jpeg;base64,") &&
        image.length < 6_000_000
      )
        return image;
    }
    throw new ImportError("Could not encode the image. Try a smaller copy.");
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
async function rasterType(file: Blob) {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const header = String.fromCharCode(...bytes);
  if (header.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (header.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (header.startsWith("RIFF") && header.slice(8) === "WEBP")
    return "image/webp";
  throw new ImportError("Unsupported image. Choose a PNG, JPG or WebP file.");
}
export async function prepareImage(file: Blob): Promise<string> {
  const type = await rasterType(file);
  const url = URL.createObjectURL(file.slice(0, file.size, type));
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    const scale = Math.min(1, imageScale(width, height));
    return await jpegFrame(width * scale, height * scale, (ctx) => {
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, 0, 0, ctx.canvas.width, ctx.canvas.height);
    });
  } catch (error) {
    if (error instanceof ImportError) throw error;
    throw new ImportError(
      "Could not read this image. Export it again as PNG, JPG or WebP.",
    );
  } finally {
    image.removeAttribute("src");
    URL.revokeObjectURL(url);
  }
}
