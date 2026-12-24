import { getAuthenticatedIdentity } from "@/lib/auth";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { NextRequest, NextResponse } from "next/server";


export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  let client: Client | undefined;

  try {

    const identity = getAuthenticatedIdentity(request);
    if (!identity) {
      return NextResponse.json({ error: "Please log in to continue." }, { status: 401 });
    }

    const body = await request.json().catch(() => null);

    const confirmationId = body?.confirmationId;
    const confirmHighValue = body?.confirmHighValue;

    if (
      typeof confirmationId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(confirmationId)
    ) {
      return NextResponse.json(
        { error: "A valid confirmation ID is required." },
        { status: 400 }
      );
    }

    if (confirmHighValue !== undefined && typeof confirmHighValue !== "boolean") {
      return NextResponse.json(
        { error: "Invalid high-value confirmation value." },
        { status: 400 }
      );
    }

    const mcpUrl = process.env.MCP_SERVER_URL || "http://127.0.0.1:8001/mcp";
    const url = new URL(mcpUrl);

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return NextResponse.json(
        { error: "Invalid MCP server configuration." },
        { status: 500 }
      );
    }

    client = new Client({
      name: "twiggy-genie-confirmation",
      version: "1.1.0",
    });


await client.connect(new StreamableHTTPClientTransport(url, { requestInit: { headers: identity.headers } }));

    const result = await client.callTool({
      name: "place_order",
      arguments: {
        confirmation_id: confirmationId,
        confirm_high_value: confirmHighValue === true,
      },
    });

    const content = (result as {
      content?: Array<{ type: string; text?: string }>
    }).content;

    const textContent = Array.isArray(content)
      ? content
          .filter((part) => part.type === "text" && typeof part.text === "string")
          .map((part) => part.text as string)
          .join("\n")
      : "";

    let data: any;
    try {
      data = result.structuredContent || JSON.parse(textContent);
    } catch {
      data = { response: textContent };
    }

    if (result.isError || data?.success === false) {
      return NextResponse.json(
        { error: data?.error || "Order confirmation was rejected." },
        { status: 400 }
      );
    }

    return NextResponse.json({ result: data });
  } catch (error) {
    console.error("Order confirmation error:", error);

    return NextResponse.json(
      { error: "Order confirmation failed. Check the order service and retry." },
      { status: 500 }
    );
  } finally {
    if (client) {
      try {
        await client.close();
      } catch (error) {
        console.error("MCP cleanup error:", error);
      }
    }
  }
}
