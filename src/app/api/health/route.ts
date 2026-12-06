import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "proofrun-backend",
    databaseConfigured: Boolean(process.env.DATABASE_URL),
    backendProxyConfigured: Boolean(
      process.env.BACKEND_URL || process.env.NEXT_PUBLIC_BACKEND_URL
    ),
    timestamp: new Date().toISOString(),
  });
}
