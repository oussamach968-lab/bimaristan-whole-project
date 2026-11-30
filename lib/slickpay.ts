import "server-only";

/**
 * SlickPay API client — SERVER ONLY. Matches SlickPay API v2.
 *
 * .env.local:
 *   SLICKPAY_PUBLIC_KEY=...      Bearer token
 *   SLICKPAY_BASE_URL=https://devapi.slick-pay.com   (test) | https://prodapi.slick-pay.com (live)
 *   SLICKPAY_ACCOUNT_UUID=...    your bank-account UUID (from GET /users/accounts).
 *                                Optional if a DEFAULT account is set in your SlickPay dashboard.
 */

const BASE_URL = process.env.SLICKPAY_BASE_URL ?? "https://devapi.slick-pay.com";
const PUBLIC_KEY = process.env.SLICKPAY_PUBLIC_KEY ?? "";
const ACCOUNT_UUID = process.env.SLICKPAY_ACCOUNT_UUID ?? "";
const WEBHOOK_SECRET = process.env.SLICKPAY_WEBHOOK_SECRET ?? "";
const API = `${BASE_URL}/api/v2`;

function authHeaders() {
  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    Authorization: `Bearer ${PUBLIC_KEY}`,
  };
}

export type CreateInvoiceResult =
  | { ok: true; invoiceId: string; paymentUrl: string }
  | { ok: false; error: string };

/**
 * Create a SlickPay invoice. `amount` is DZD (must be > 100). Returns the SATIM
 * payment URL (root `url` per docs) + invoice id. `fees: 100` = client pays the
 * commission on top; set customer fields since we address the invoice to the buyer.
 */
export async function createInvoice(params: {
  amount: number;
  returnUrl: string;
  itemName: string;
  customerName?: string;
  customerEmail?: string;
  /** Internal reference (sub id, enrollment id, pack id) sent back in the webhook payload. */
  reference?: string;
}): Promise<CreateInvoiceResult> {
  if (!PUBLIC_KEY) return { ok: false, error: "SlickPay key not configured." };
  if (params.amount <= 100) {
    return { ok: false, error: "SlickPay requires an amount greater than 100 DZD." };
  }

  // Recipient details (docs: required when no saved `contact` is used).
  const name = (params.customerName ?? "Bimaristan Student").trim();
  const firstname = name.split(" ")[0] || "Bimaristan";
  const lastname = name.split(" ").slice(1).join(" ") || "Student";

  const body: Record<string, unknown> = {
    amount: params.amount,
    url: params.returnUrl,
    fees: 100, // client pays the commission on top of the amount
    items: [{ name: params.itemName, price: params.amount, quantity: 1 }],
    firstname,
    lastname,
    address: "Algeria",
    email: params.customerEmail || "student@bimaristan.dz",
  };
  if (ACCOUNT_UUID) body.account = ACCOUNT_UUID;

  // Webhook: SlickPay POSTs to this endpoint when payment status changes.
  // Falls back gracefully if SLICKPAY_WEBHOOK_SECRET isn't set yet.
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  if (siteUrl && WEBHOOK_SECRET) {
    body.webhook_url = `${siteUrl}/api/slickpay/webhook`;
    body.webhook_signature = WEBHOOK_SECRET;
    if (params.reference) {
      body.webhook_meta_data = { reference: params.reference };
    }
  }

  try {
    const res = await fetch(`${API}/users/invoices`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify(body),
    });

    const data = await res.json().catch(() => null);
    if (!res.ok || !data) {
      const detail =
        data && typeof data === "object" ? JSON.stringify(data).slice(0, 400) : "(no body)";
      return { ok: false, error: `SlickPay error ${res.status}: ${detail}` };
    }

    // Success: root `url` is the SATIM payment page; root `id` is the invoice id.
    const paymentUrl = data.url as string | undefined;
    const invoiceId = String(data.id ?? "");
    if (!paymentUrl || !invoiceId) {
      return { ok: false, error: `SlickPay response missing url/id: ${JSON.stringify(data).slice(0, 300)}` };
    }
    return { ok: true, invoiceId, paymentUrl };
  } catch (e) {
    return { ok: false, error: `Could not reach SlickPay: ${String(e)}` };
  }
}

export type InvoiceStatus = "paid" | "unpaid" | "unknown";

/** Check payment status. Docs: paid ⇔ `completed === 1`. */
export async function getInvoiceStatus(invoiceId: string): Promise<InvoiceStatus> {
  if (!PUBLIC_KEY) return "unknown";
  try {
    const res = await fetch(`${API}/users/invoices/${invoiceId}`, {
      method: "GET",
      headers: authHeaders(),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) return "unknown";

    // `completed` appears at the root and inside `data`.
    const completed =
      (data.completed ?? (data.data as { completed?: number } | undefined)?.completed) as
        | number
        | undefined;
    if (Number(completed) === 1) return "paid";
    return "unpaid";
  } catch {
    return "unknown";
  }
}

export type SlickAccount = { uuid: string; title: string; rib: string; isDefault: boolean };

/**
 * List your merchant bank accounts. One-time helper: call it to find your
 * account UUID, then set SLICKPAY_ACCOUNT_UUID in .env.local.
 */
export async function getAccounts(): Promise<
  { ok: true; accounts: SlickAccount[] } | { ok: false; error: string }
> {
  if (!PUBLIC_KEY) return { ok: false, error: "SlickPay key not configured." };
  try {
    const res = await fetch(`${API}/users/accounts`, { method: "GET", headers: authHeaders() });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) return { ok: false, error: `SlickPay error ${res.status}: ${JSON.stringify(data)}` };
    const list = (data.data ?? []) as { uuid: string; title: string; rib: string; default: number }[];
    return {
      ok: true,
      accounts: list.map((a) => ({ uuid: a.uuid, title: a.title, rib: a.rib, isDefault: a.default === 1 })),
    };
  } catch (e) {
    return { ok: false, error: `Could not reach SlickPay: ${String(e)}` };
  }
}
