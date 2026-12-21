type TextBox = { rawValue?: string };
type TextDetectorCtor = new () => { detect: (source: ImageBitmap) => Promise<TextBox[]> };

/** Words already visible to the browser's own text detector. Empty when it cannot read the photo. */
export async function detectMenuImage(file: Blob): Promise<string> {
  const Detector = (globalThis as { TextDetector?: TextDetectorCtor }).TextDetector;
  if (!Detector || typeof createImageBitmap !== "function") return "";
  try {
    const bitmap = await createImageBitmap(file);
    const boxes = await new Detector().detect(bitmap);
    bitmap.close();
    return boxes.map((box) => box.rawValue ?? "").filter(Boolean).join("\n");
  } catch {
    return "";
  }
}

/** A smaller JPEG, as base64, for the server reader. The photo is not kept in the browser. */
export async function menuPhotoPayload(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const max = 1600;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("Could not read that photo. Paste the lines.");
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((next) => (next ? resolve(next) : reject(new Error("Could not read that photo. Paste the lines."))), "image/jpeg", 0.7);
  });
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index] ?? 0);
  return btoa(binary);
}
