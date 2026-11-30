import { NextResponse } from "next/server";

/** A prepaid link from an ambassador: open it inside the dashboard (sign in first if needed). */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const safe = /^[a-z0-9]{10,40}$/.test(token) ? token : "x";
  return NextResponse.redirect(new URL(`/dashboard/gift/${safe}`, req.url));
}
