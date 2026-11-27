import { z } from "zod";
import { MAX_LISTING_IMAGES, MAX_LISTING_TEXT } from "./limits";

export { MAX_LISTING_IMAGES, MAX_LISTING_TEXT };

// POST /api/listing body (EXTENSION_SPEC §5.1). The extension builds the payload from the page the
// user is looking at, after a click; the server only ever sees this.

export const ListingPayloadSchema = z.object({
  url: z.string().url().max(2048),
  title: z.string().max(500),
  pageText: z.string().max(MAX_LISTING_TEXT),
  imageUrls: z.array(z.string().max(2048)).max(MAX_LISTING_IMAGES).default([]),
  source: z.literal("immobilienscout24"),
  stagingHints: z.array(z.string().max(100)).max(50).default([]),
  temporaryUseHints: z.array(z.string().max(100)).max(50).default([]),
  extractedAt: z.string().max(64),
  images: z
    .array(
      z.object({
        mimeType: z.string().max(100),
        // 20 MB of bytes is about 27 million base64 characters
        base64: z.string().max(Math.ceil((20 * 1024 * 1024 * 4) / 3) + 8),
      }),
    )
    .max(MAX_LISTING_IMAGES)
    .default([]),
});
export type ListingPayload = z.infer<typeof ListingPayloadSchema>;

/** What the server keeps about the listing (never the photos twice: those are session files). */
export type ListingMeta = {
  url: string;
  title: string;
  source: "immobilienscout24";
  stagingHints: string[];
  temporaryUseHints: string[];
  extractedAt: string;
};
