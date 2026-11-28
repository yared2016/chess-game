export function formatEtb(amountEtb: number): string {
  return `${amountEtb.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ETB`;
}

export function formatSantimsToEtb(santims: number | bigint | undefined | null): string {
  if (santims === undefined || santims === null) return "0.00 ETB";
  return formatEtb(Number(santims) / 100);
}

export function formatDateTime(ts: number | undefined | null): string {
  if (!ts) return "—";
  return new Date(ts).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function describeError(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  return "Operation failed";
}
