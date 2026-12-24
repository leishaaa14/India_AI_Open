import { NextRequest } from "next/server";
import { authenticate } from "@/lib/auth-proxy";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  return authenticate(request, "register");
}
