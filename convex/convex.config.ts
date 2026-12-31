import { defineApp } from "convex/server";
import { v } from "convex/values";
export default defineApp({
  env: {
    COMPOSIO_API_KEY: v.optional(v.string()),
    COMPOSIO_USER_API_KEY: v.optional(v.string()),
    COMPOSIO_ORG_ID: v.optional(v.string()),
    COMPOSIO_PROJECT_ID: v.optional(v.string()),
    COMPOSIO_AUTH_CONFIG_ID: v.optional(v.string()),
    COMPOSIO_FREE_ACCESS_CONFIRMED: v.optional(v.string()),
    AFTERIMAGE_APP_ORIGIN: v.optional(v.string()),
    ASSEMBLYAI_API_KEY: v.optional(v.string()),
    ASSEMBLYAI_FREE_ACCESS_CONFIRMED: v.optional(v.string()),
    PHOTON_SIGNING_SECRET: v.optional(v.string()),
    PHOTON_PROJECT_ID: v.optional(v.string()),
    PHOTON_WEBHOOK_PROTOCOL: v.optional(v.union(v.literal("v2"), v.literal("spectrum-v0"))),
    PHOTON_WEBHOOK_ID: v.optional(v.string()),
    PHOTON_FREE_ACCESS_CONFIRMED: v.optional(v.string()),
    WORKOS_CLIENT_ID: v.optional(v.string()),
    SUPERMEMORY_API_KEY: v.optional(v.string()),
    SUPERMEMORY_FREE_ACCESS_CONFIRMED: v.optional(v.string()),
    SENTRY_DSN: v.optional(v.string()),
    SENTRY_FREE_ACCESS_CONFIRMED: v.optional(v.string()),
  },
});
