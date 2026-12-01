import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireAdmin, requirePlayer } from "./lib/auth";

export const generateUploadUrl = mutation(async (ctx) => {
  await requirePlayer(ctx);
  return await ctx.storage.generateUploadUrl();
});

export const getUrl = query({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    return await ctx.storage.getUrl(args.storageId);
  },
});

export const getFileUrl = mutation({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    return await ctx.storage.getUrl(args.storageId);
  },
});
