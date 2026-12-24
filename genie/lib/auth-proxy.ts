import { NextRequest, NextResponse } from "next/server";

const API_URL = (
  process.env.COMMERCE_API_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

export async function authenticate(
  request: NextRequest,
  endpoint: "register" | "login"
) {
  try {
    const body = await request.json();

    const upstream = await fetch(`${API_URL}/auth/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: body.email,
        password: body.password,
      }),
      cache: "no-store",
    });

    const data = await upstream.json().catch(() => ({}));

    if (!upstream.ok) {
      return NextResponse.json(
        { error: data.detail || data.error || "Authentication failed." },
        { status: upstream.status }
      );
    }

    if (typeof data.token !== "string" || !data.token) {
      return NextResponse.json(
        { error: "Authentication service returned an invalid session." },
        { status: 502 }
      );
    }

    const response = NextResponse.json({
      success: true,
      user: data.user ?? null,
    });

    response.cookies.set({
      name: "twiggy_session",
      value: data.token,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge:
        typeof data.expires_in === "number"
          ? Math.max(0, Math.min(data.expires_in, 43200))
          : 43200,
    });

    return response;
  } catch {
    return NextResponse.json(
      { error: "Unable to reach the authentication service." },
      { status: 502 }
    );
  }
}
