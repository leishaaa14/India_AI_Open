import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

const ISSUER = "twiggy-commerce";
const AUDIENCE = "twiggy-genie";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type SessionPayload = {
  iss: string;
  aud: string;
  sub: string;
  iat: number;
  exp: number;
};

export function getAuthenticatedIdentity(request: NextRequest): {
  userId: string;
  headers: Record<string, string>;
} | null {
  try {
    const token = request.cookies.get("twiggy_session")?.value;
    const sessionSecret = process.env.SESSION_SECRET;
    const internalSecret = process.env.INTERNAL_AUTH_SECRET;

    if (!token || !sessionSecret || !internalSecret) return null;

    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const [encodedHeader, encodedPayload, suppliedSignature] = parts;

    const expectedSignature = createHmac("sha256", sessionSecret)
      .update(`${encodedHeader}.${encodedPayload}`)
      .digest("base64url");

    const expectedBuffer = Buffer.from(expectedSignature);
    const suppliedBuffer = Buffer.from(suppliedSignature);

    if (
      expectedBuffer.length !== suppliedBuffer.length ||
      !timingSafeEqual(expectedBuffer, suppliedBuffer)
    ) {
      return null;
    }

    const header = JSON.parse(
      Buffer.from(encodedHeader, "base64url").toString("utf8")
    );

    const payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as SessionPayload;

    const now = Math.floor(Date.now() / 1000);

    if (
      header.alg !== "HS256" ||
      payload.iss !== ISSUER ||
      payload.aud !== AUDIENCE ||
      typeof payload.sub !== "string" ||
      !UUID_PATTERN.test(payload.sub) ||
      typeof payload.exp !== "number" ||
      typeof payload.iat !== "number" ||
      payload.exp <= now ||
      payload.iat > now + 60
    ) {
      return null;
    }

    const internalSignature = createHmac("sha256", internalSecret)
      .update(payload.sub)
      .digest("hex");

    return {
      userId: payload.sub,
      headers: {
        "X-Twiggy-User": payload.sub,
        "X-Twiggy-Signature": internalSignature,
      },
    };
  } catch {
    return null;
  }
}
