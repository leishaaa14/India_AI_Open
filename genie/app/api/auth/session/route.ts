import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedIdentity } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const identity = getAuthenticatedIdentity(request);

  if (!identity) {
    return NextResponse.json(
      { authenticated: false },
      { status: 401 }
    );
  }

  try {
    const apiUrl = (
      process.env.COMMERCE_API_URL || "http://127.0.0.1:8000"
    ).replace(/\/+$/, "");

    const upstream = await fetch(`${apiUrl}/auth/session`, {
      method: "GET",
      headers: identity.headers,
      cache: "no-store",
    });

    const data = await upstream.json().catch(() => ({}));

    if (!upstream.ok) {
      return NextResponse.json(
        { authenticated: false },
        { status: upstream.status }
      );
    }

    return NextResponse.json({
      authenticated: true,
      user: data.user ?? { id: identity.userId },
    });
  } catch {
    return NextResponse.json(
      { authenticated: false, error: "Session service unavailable." },
      { status: 502 }
    );
  }
}
