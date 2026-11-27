import type { MetadataRoute } from "next";
import { appUrl } from "@/server/env";

export default function robots(): MetadataRoute.Robots {
  const base = appUrl();
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/app", "/admin", "/partner", "/api"] },
    sitemap: `${base}/sitemap.xml`,
  };
}
