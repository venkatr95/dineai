import { describe, expect, it } from "vitest";
import { destinationAfterLogin, safeNext } from "./auth-redirect";

describe("destinationAfterLogin", () => {
  it("sends admins to the admin desk", () => {
    expect(destinationAfterLogin("admin", null)).toBe("/admin");
    expect(destinationAfterLogin("admin", "/app")).toBe("/admin");
    expect(destinationAfterLogin("admin", "/admin/catalog")).toBe("/admin/catalog");
  });

  it("keeps diner paths for other roles and blocks the admin desk", () => {
    expect(destinationAfterLogin("user", "/app/saved")).toBe("/app/saved");
    expect(destinationAfterLogin("user", "/admin")).toBe("/app");
    expect(destinationAfterLogin("partner", null)).toBe("/app");
  });

  it("rejects external next targets", () => {
    expect(safeNext("//evil.example")).toBeNull();
    expect(destinationAfterLogin("user", "https://evil.example")).toBe("/app");
    expect(destinationAfterLogin("admin", "https://evil.example")).toBe("/admin");
  });
});
