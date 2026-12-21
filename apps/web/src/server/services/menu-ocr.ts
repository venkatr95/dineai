import { HttpError } from "../errors";

const MAX_BYTES = 2_500_000;

/** Turn a data URL or raw base64 photo into bytes. The caller reads it and does not store it. */
export function decodeMenuImage(value: string): Buffer {
  const payload = value.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "").replace(/\s/g, "");
  if (!payload || payload.length > 4_000_000 || !/^[A-Za-z0-9+/=]+$/.test(payload)) {
    throw new HttpError(400, "invalid", "Send a photo of the menu.");
  }
  const bytes = Buffer.from(payload, "base64");
  if (bytes.length < 32 || bytes.length > MAX_BYTES) {
    throw new HttpError(400, "invalid", "That photo is empty or too large. Try a closer crop.");
  }
  if (!isImage(bytes)) throw new HttpError(400, "invalid", "Send a JPEG, PNG, or WebP photo.");
  return bytes;
}

function isImage(bytes: Buffer): boolean {
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const webp = bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  return jpeg || png || webp;
}

type Worker = {
  recognize: (image: Buffer) => Promise<{ data: { text?: string } }>;
  terminate: () => Promise<unknown>;
};

let queue: Promise<void> = Promise.resolve();
let workerPromise: Promise<Worker> | null = null;

async function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = await import("tesseract.js");
      return createWorker("eng+deu");
    })().catch((error: unknown) => {
      workerPromise = null;
      throw error;
    });
  }
  return workerPromise;
}

async function resetWorker(): Promise<void> {
  const current = workerPromise;
  workerPromise = null;
  if (!current) return;
  await current.then((worker) => worker.terminate()).catch(() => undefined);
}

/** Read words from a menu photo. One reader runs at a time. The bytes are not saved. */
export async function readMenuPhotoText(bytes: Buffer): Promise<string> {
  const run = queue.then(() => recognize(bytes));
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function recognize(bytes: Buffer): Promise<string> {
  try {
    const engine = await getWorker();
    const result = await engine.recognize(bytes);
    return result.data.text ?? "";
  } catch (error) {
    await resetWorker();
    throw error;
  }
}
