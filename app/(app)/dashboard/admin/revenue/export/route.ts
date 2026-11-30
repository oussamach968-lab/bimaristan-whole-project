import { getAppUser } from "@/lib/supabase/auth";
import { CSV_BOM, csvLine, type CsvCell } from "@/lib/csv";
import { getRevenueSummary, getSubscriptionRows, parseFilters } from "@/lib/admin-revenue";
import { dateOnly, durationLabel, methodLabel, STATUS_LABEL } from "@/lib/admin-money-format";

export const dynamic = "force-dynamic";

const PAGE = 1000;
const MAX_PAGES = 100; // 100,000 rows is far more than the platform will ever have

/**
 * GET /dashboard/admin/revenue/export?kind=summary|subscriptions&…filters
 * Admin / super admin only (the database checks the role again).
 * Semicolon-separated by default so French/Algerian Excel opens it in columns;
 * add &sep=comma for the standard comma version.
 */
export async function GET(req: Request) {
  const me = await getAppUser();
  if (!me || (me.role !== "admin" && me.role !== "super_admin")) {
    return new Response("Forbidden", { status: 403 });
  }

  const url = new URL(req.url);
  const sp = Object.fromEntries(url.searchParams.entries());
  const f = parseFilters(sp);
  const kind = sp.kind === "summary" ? "summary" : "subscriptions";
  const sep = sp.sep === "comma" ? "," : ";";
  const today = new Date().toISOString().slice(0, 10);

  const lines: string[] = [];

  if (kind === "summary") {
    const res = await getRevenueSummary(f.from, f.to);
    if (!res.ok) return new Response("Could not build the export.", { status: 500 });
    lines.push(
      csvLine(
        [
          "University", "Active students", "Active subscriptions", "Ending within 30 days", "Next end date", "Last end date",
          "Active 1 month", "Active 6 months", "Active 1 year", "Active other",
          "Paid subscriptions", "Gross DZD", "Refunded DZD", "Net DZD",
          "Wallet payments", "Wallet DZD", "Card payments", "Card DZD", "Free subscriptions", "BaridiMob/CCP payments", "BaridiMob/CCP DZD",
        ],
        sep
      )
    );
    for (const r of res.rows) {
      lines.push(
        csvLine(
          [
            r.universityName, r.activeStudents, r.activeSubs, r.expiring30d,
            dateOnly(r.nextExpiry) === "—" ? "" : dateOnly(r.nextExpiry),
            dateOnly(r.lastExpiry) === "—" ? "" : dateOnly(r.lastExpiry),
            r.active1month, r.active6months, r.active1year, r.activeOther,
            r.paidCount, r.gross, r.refunded, r.net,
            r.walletCount, r.walletAmount, r.cardCount, r.cardAmount, r.freeCount, r.manualCount, r.manualAmount,
          ] as CsvCell[],
          sep
        )
      );
    }
  } else {
    lines.push(
      csvLine(
        ["Student", "Email", "Phone", "University", "Faculty", "Year", "Plan length", "Payment method", "Status", "Amount DZD", "Refunded DZD", "Starts", "Ends", "Days left"],
        sep
      )
    );
    for (let page = 0; page < MAX_PAGES; page++) {
      const res = await getSubscriptionRows(f, PAGE, page * PAGE);
      if (!res.ok) return new Response("Could not build the export.", { status: 500 });
      for (const r of res.rows) {
        lines.push(
          csvLine(
            [
              r.fullName, r.email, r.phone, r.universityName, r.facultyName, r.yearLabel,
              durationLabel(r.duration), methodLabel(r.method), STATUS_LABEL[r.status] ?? r.status,
              r.amount, r.refunded,
              dateOnly(r.startsAt) === "—" ? "" : dateOnly(r.startsAt),
              dateOnly(r.expiresAt) === "—" ? "" : dateOnly(r.expiresAt),
              r.daysLeft,
            ] as CsvCell[],
            sep
          )
        );
      }
      if (res.rows.length < PAGE) break;
    }
  }

  return new Response(CSV_BOM + lines.join("\r\n") + "\r\n", {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="bimaristan-${kind === "summary" ? "revenue-by-university" : "subscriptions"}-${today}.csv"`,
      "cache-control": "no-store",
    },
  });
}
