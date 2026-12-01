import { fetchQuery } from "convex/nextjs";
import type { FunctionArgs, FunctionReference, FunctionReturnType } from "convex/server";

const PUBLIC_FETCH_TIMEOUT_MS = 600;

/**
 * Safely fetches public Convex query data during server rendering with a strict
 * timeout so SSR HTML includes real content while never stalling or breaking offline builds.
 */
export async function fetchPublicConvexQuery<Query extends FunctionReference<"query">>(
  query: Query,
  args: FunctionArgs<Query>,
  timeoutMs = PUBLIC_FETCH_TIMEOUT_MS,
): Promise<FunctionReturnType<Query> | null> {
  if (!process.env.NEXT_PUBLIC_CONVEX_URL) {
    return null;
  }

  try {
    const result = await Promise.race([
      fetchQuery(query, args),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);
    return result;
  } catch {
    return null;
  }
}
