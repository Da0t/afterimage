import { ConvexError } from "convex/values";
import type { MutationCtx, QueryCtx } from "../_generated/server";

/** Most people in one room, so every list of members is complete. */
export const MAX_MEMBERS = 100;

async function person(ctx: QueryCtx, subject: string) {
  return await ctx.db
    .query("users")
    .withIndex("by_subject", (q) => q.eq("subject", subject))
    .unique();
}

/** The name a person chose, or null. Check first that the caller may see it. */
export async function nameOf(ctx: QueryCtx, subject: string) {
  return (await person(ctx, subject))?.name ?? null;
}

/** Pass only a subject from the verified sign-in. */
export async function setName(ctx: MutationCtx, subject: string, name: string) {
  const chosen = name.trim().replace(/\s+/g, " ");
  if (!chosen || chosen.length > 60)
    throw new ConvexError("Choose a name between 1 and 60 characters");
  const existing = await person(ctx, subject);
  if (!existing) await ctx.db.insert("users", { subject, name: chosen });
  else if (existing.name !== chosen)
    await ctx.db.patch("users", existing._id, { name: chosen });
}
