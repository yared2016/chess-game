import { NextResponse } from "next/server";
import {
  escapeHtml,
  resolveSafeAppUrl,
  timingSafeEqualStrings,
} from "@/lib/security/server";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Next.js API route to dispatch transactional emails via Resend.
 * Protected by server-to-server bearer authentication (NOTIFICATION_SECRET / EVE_SERVER_SECRET).
 */
export async function POST(req: Request) {
  const configuredSecret =
    process.env.NOTIFICATION_SECRET?.trim() || process.env.EVE_SERVER_SECRET?.trim();
  if (!configuredSecret) {
    return NextResponse.json(
      { error: "notification-secret-not-configured" },
      { status: 503 },
    );
  }

  const authHeader = req.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  const providedSecret = match?.[1]?.trim() ?? "";

  if (!timingSafeEqualStrings(providedSecret, configuredSecret)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { to, subject, title, message, link } = body ?? {};

    if (
      typeof to !== "string" ||
      !EMAIL_RE.test(to.trim()) ||
      typeof subject !== "string" ||
      !subject.trim() ||
      typeof message !== "string" ||
      !message.trim()
    ) {
      return NextResponse.json(
        { error: "Missing or invalid required fields: to, subject, message" },
        { status: 400 },
      );
    }

    const apiKey = process.env.RESEND_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json({
        success: true,
        simulated: true,
      });
    }

    const safeTitle = escapeHtml(
      typeof title === "string" && title.trim() ? title.trim() : subject.trim(),
    );
    const safeMessage = escapeHtml(message.trim());
    const safeSubject = subject.trim().slice(0, 200);
    const targetUrl =
      typeof link === "string" && link.trim()
        ? resolveSafeAppUrl(link.trim())
        : null;
    const safeHref = targetUrl ? escapeHtml(targetUrl) : null;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Abay Chess <onboarding@resend.dev>",
        to: to.trim(),
        subject: safeSubject,
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 28px; background: #050505; color: #f8fafc; border-radius: 16px; border: 1px solid #27272a;">
            <h2 style="color: #e5a93c; margin-top: 0; font-size: 20px;">${safeTitle}</h2>
            <p style="font-size: 15px; line-height: 1.6; color: #cbd5e1; margin-bottom: 24px;">${safeMessage}</p>
            ${safeHref ? `<a href="${safeHref}" style="display: inline-block; background: #e5a93c; color: #000000; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: bold; font-size: 14px;">View Details</a>` : ""}
            <hr style="border: 0; border-top: 1px solid #27272a; margin: 28px 0;" />
            <p style="font-size: 12px; color: #71717a; margin: 0;">Abay Chess Platform · Fair play, instant Ethiopian escrow</p>
          </div>
        `,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      console.error("[Resend API Error]", data);
      return NextResponse.json({ error: "email-delivery-failed" }, { status: 502 });
    }

    return NextResponse.json({ success: true, id: data?.id });
  } catch (err) {
    console.error("[Email API Handler Error]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
