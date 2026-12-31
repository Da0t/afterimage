import { defineApp } from "convex/server";
import { v } from "convex/values";
export default defineApp({
  env: {
    ASSEMBLYAI_API_KEY: v.optional(v.string()),
    ASSEMBLYAI_FREE_ACCESS_CONFIRMED: v.optional(v.string()),
    PHOTON_SIGNING_SECRET: v.optional(v.string()),
    PHOTON_WEBHOOK_ID: v.optional(v.string()),
    PHOTON_FREE_ACCESS_CONFIRMED: v.optional(v.string()),
    WORKOS_CLIENT_ID: v.optional(v.string()),
    SUPERMEMORY_API_KEY: v.optional(v.string()),
    SUPERMEMORY_FREE_ACCESS_CONFIRMED: v.optional(v.string()),
    SENTRY_DSN: v.optional(v.string()),
    SENTRY_FREE_ACCESS_CONFIRMED: v.optional(v.string()),
  },
});
