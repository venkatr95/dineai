import { describe, expect, it } from "vitest";
import { decodeMenuImage } from "./menu-ocr";

const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

describe("menu photo bytes", () => {
  it("accepts a data URL and a raw PNG", () => {
    expect(decodeMenuImage(`data:image/png;base64,${PNG}`).subarray(0, 4).toString("hex")).toBe("89504e47");
    expect(decodeMenuImage(PNG)[0]).toBe(0x89);
  });

  it("rejects a file that is not a photo or is too large", () => {
    expect(() => decodeMenuImage(Buffer.from("this is not a photo file at all!!").toString("base64"))).toThrow(/JPEG, PNG, or WebP/);
    expect(() => decodeMenuImage("@@@@")).toThrow(/photo of the menu/);
    expect(() => decodeMenuImage("A".repeat(4_000_000))).toThrow(/too large/);
  });
});
