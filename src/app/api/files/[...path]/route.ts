import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  try {
    const { path: segments } = await context.params;
    const safeSegments = segments.filter((s) => s !== ".." && s !== ".");
    const rootDir = process.cwd();
    const targetPath = path.resolve(rootDir, ...safeSegments);
    const uploadsRoot = path.resolve(rootDir, "uploads");
    const demoInvoicesRoot = path.resolve(rootDir, "public", "demo-invoices");
    const demoRefundsRoot = path.resolve(rootDir, "public", "demo-refunds");

    if (
      !targetPath.startsWith(uploadsRoot) &&
      !targetPath.startsWith(demoInvoicesRoot) &&
      !targetPath.startsWith(demoRefundsRoot)
    ) {
      return NextResponse.json({ error: "Forbidden path" }, { status: 403 });
    }

    if (!fs.existsSync(targetPath)) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    const buffer = fs.readFileSync(targetPath);
    const lower = targetPath.toLowerCase();
    const contentType = lower.endsWith(".pdf")
      ? "application/pdf"
      : lower.endsWith(".svg")
      ? "image/svg+xml"
      : lower.endsWith(".png")
      ? "image/png"
      : lower.endsWith(".webp")
      ? "image/webp"
      : lower.endsWith(".jpg") || lower.endsWith(".jpeg")
      ? "image/jpeg"
      : "application/octet-stream";

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `inline; filename="${path.basename(targetPath)}"`,
      },
    });
  } catch (err) {
    console.error("GET /api/files error:", err);
    return NextResponse.json({ error: "Failed to read file" }, { status: 500 });
  }
}
