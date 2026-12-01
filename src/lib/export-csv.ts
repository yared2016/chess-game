// src/lib/export-csv.ts — Browser CSV exporter for financial transactions

export interface ExportableTransaction {
  timestamp: number;
  type: string;
  amountEtb: number;
  feeEtb: number;
  netEtb: number;
  status: string;
  method: string;
  reference: string;
  description: string;
}

const FORMULA_TRIGGER_RE = /^[\s\u0000-\u001f]*[=+\-@\t\r]/;

export function sanitizeCsvCell(raw: string | number | null | undefined): string {
  const str = raw == null ? "" : String(raw);
  const safe = FORMULA_TRIGGER_RE.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildTransactionsCsv(transactions: ExportableTransaction[]): string {
  const headers = [
    "Date & Time",
    "Type",
    "Amount (ETB)",
    "Fee (ETB)",
    "Net Amount (ETB)",
    "Status",
    "Method",
    "Reference",
    "Description",
  ];

  const rows = transactions.map((t) => {
    const dateStr = new Date(t.timestamp).toLocaleString("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
    });
    return [
      sanitizeCsvCell(dateStr),
      sanitizeCsvCell(t.type),
      t.amountEtb.toFixed(2),
      t.feeEtb ? t.feeEtb.toFixed(2) : "0.00",
      t.netEtb.toFixed(2),
      sanitizeCsvCell(t.status),
      sanitizeCsvCell(t.method),
      sanitizeCsvCell(t.reference),
      sanitizeCsvCell(t.description || ""),
    ].join(",");
  });

  return [headers.join(","), ...rows].join("\r\n");
}

export function exportTransactionsToCsv(
  transactions: ExportableTransaction[],
  filename = `abaychess-transactions-${new Date().toISOString().slice(0, 10)}.csv`,
) {
  if (!transactions || transactions.length === 0) {
    alert("No transactions available to export for this period.");
    return;
  }

  const csvContent = buildTransactionsCsv(transactions);
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
