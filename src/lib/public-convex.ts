import { ConvexHttpClient } from "convex/browser";
import type { FunctionArgs, FunctionReference, FunctionReturnType } from "convex/server";

const PUBLIC_FETCH_TIMEOUT_MS = 1200;
const PUBLIC_REVALIDATE_SECONDS = 60;

/**
 * Safely fetches public Convex query data during server rendering with ISR
 * revalidation and a strict timeout so SSR HTML includes real content while
 * keeping pages cacheable and never stalling offline builds.
 */
export async function fetchPublicConvexQuery<Query extends FunctionReference<"query">>(
  query: Query,
  args: FunctionArgs<Query>,
  timeoutMs = PUBLIC_FETCH_TIMEOUT_MS,
): Promise<FunctionReturnType<Query> | null> {
  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL?.trim();
  if (!convexUrl) {
    return null;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    // Use ConvexHttpClient directly rather than convex/nextjs fetchQuery so we
    // don't inject cache: "no-store", preserving Next.js ISR on / and /leaderboard.
    const client = new ConvexHttpClient(convexUrl, {
      logger: false,
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          next: { revalidate: PUBLIC_REVALIDATE_SECONDS },
          signal: AbortSignal.timeout(timeoutMs),
        }),
    });

    const result = await Promise.race([
      client.query(query, args),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
      }),
    ]);
    return result;
  } catch {
    return null;
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}
