import type { ReactNode } from "react";
import AuthGate from "@/components/auth-gate";

export const metadata = {
  title: "Twiggy Genie | Food Ordering Assistant",
  description:
    "An AI-powered conversational food ordering assistant using Groq and MCP.",
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <AuthGate>{children}</AuthGate>
      </body>
    </html>
  );
}