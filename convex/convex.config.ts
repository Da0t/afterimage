import { defineApp } from "convex/server";
import { v } from "convex/values";
export default defineApp({
  env: {
    WORKOS_CLIENT_ID: v.optional(v.string()),
    SUPERMEMORY_API_KEY: v.optional(v.string()),
    SUPERMEMORY_FREE_ACCESS_CONFIRMED: v.optional(v.string()),
  },
});
