import "server-only";

/**
 * Send a stored PDF piece by piece (HTTP "Range"), so the reader shows the first pages
 * after downloading only what they need, instead of the whole file.
 *
 * Nothing is copied or saved: the bytes come straight from the private storage file,
 * after our own access check. The student's name is drawn over every page by the reader.
 * (Offline copies, which stay on the device, are still stamped inside the file.)
 */
export async function pdfRangeResponse(request: Request, bucket: string, storagePath: string, fileName = "document.pdf"): Promise<Response> {
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  const objectUrl = `${base}/storage/v1/object/authenticated/${bucket}/${storagePath.split("/").map(encodeURIComponent).join("/")}`;
  const range = request.headers.get("range");
  // only simple "bytes=a-b" ranges (what the reader asks for)
  const safeRange = range && /^bytes=\d+-\d*$/.test(range) ? range : null;
  const upstream = await fetch(objectUrl, {
    headers: { authorization: `Bearer ${key}`, apikey: key, ...(safeRange ? { range: safeRange } : {}) },
    cache: "no-store",
  }).catch(() => null);
  if (!upstream) return new Response("We couldn't reach the file. Check your connection and try again.", { status: 502 });
  if (upstream.status === 416) return new Response(null, { status: 416, headers: { "Content-Range": upstream.headers.get("content-range") ?? "" } });
  if (!upstream.ok || !upstream.body) return new Response("This file can't be opened right now. Please try again.", { status: upstream.status === 404 ? 404 : 502 });

  const h = new Headers({
    "Content-Type": "application/pdf",
    "Accept-Ranges": "bytes",
    "Content-Disposition": `inline; filename="${fileName.replace(/[^\w.\- ]+/g, "_").slice(0, 120) || "document.pdf"}"`,
    // this person's browser may keep the pieces for a while: going back to a page is instant
    "Cache-Control": "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
    Vary: "Range",
  });
  for (const k of ["content-length", "content-range", "etag", "last-modified"]) {
    const v = upstream.headers.get(k);
    if (v) h.set(k, v);
  }
  // streamed: big answers aren't cut by the hosting response limit
  return new Response(upstream.body, { status: upstream.status === 206 ? 206 : 200, headers: h });
}
