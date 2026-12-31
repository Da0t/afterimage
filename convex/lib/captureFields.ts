import { v } from "convex/values";

/** A checked set of photos as it is sent and stored. The type is Capture in capture.ts. */
export const captureFields = v.object({
  approximateDate: v.string(),
  photos: v.array(
    v.object({
      name: v.string(),
      sha256: v.string(),
      width: v.optional(v.number()),
      height: v.optional(v.number()),
      look: v.optional(v.string()),
      sharpness: v.optional(v.number()),
      takenAt: v.optional(v.string()),
    }),
  ),
});
