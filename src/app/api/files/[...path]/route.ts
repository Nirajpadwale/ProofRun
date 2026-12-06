import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { getActiveUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

/**
 * Streams uploaded invoice, refund proof, or reply attachments after verifying
 * user authentication, directory containment, and tenant ownership.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { path: segments } = await context.params;
    const safeSegments = segments.filter((s) => s !== ".." && s !== ".");
    if (safeSegments.length === 0) {
      return NextResponse.json({ error: "Forbidden path" }, { status: 403 });
    }

    const rootDir = process.cwd();
    const targetPath = path.resolve(rootDir, ...safeSegments);
    const uploadsRoot = path.resolve(rootDir, "uploads");
    const publicUploadsRoot = path.resolve(rootDir, "public", "uploads");

    const inUploads = targetPath.startsWith(`${uploadsRoot}${path.sep}`);
    const inPublicUploads = targetPath.startsWith(`${publicUploadsRoot}${path.sep}`);
    if (!inUploads && !inPublicUploads) {
      return NextResponse.json({ error: "Forbidden path" }, { status: 403 });
    }

    const relativePosix = path.relative(rootDir, targetPath).split(path.sep).join("/");
    const [invMatch, refMatch, msgMatch] = await Promise.all([
      prisma.invoice.findFirst({
        where: { organizationId: user.organizationId, filePath: relativePosix },
        select: { id: true },
      }),
      prisma.refundRequest.findFirst({
        where: { organizationId: user.organizationId, proofFilePath: relativePosix },
        select: { id: true },
      }),
      prisma.customerMessage.findFirst({
        where: { organizationId: user.organizationId, attachmentFilePath: relativePosix },
        select: { id: true },
      }),
    ]);

    if (!invMatch && !refMatch && !msgMatch) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    if (!fs.existsSync(targetPath)) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    const buffer = fs.readFileSync(targetPath);
    const lower = targetPath.toLowerCase();
    const contentType = lower.endsWith(".pdf")
      ? "application/pdf"
      : lower.endsWith(".png")
        ? "image/png"
        : lower.endsWith(".webp")
          ? "image/webp"
          : lower.endsWith(".jpg") || lower.endsWith(".jpeg")
            ? "image/jpeg"
            : lower.endsWith(".txt")
              ? "text/plain; charset=utf-8"
              : "application/octet-stream";

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `inline; filename="${path.basename(targetPath)}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (err) {
    console.error("GET /api/files error:", err);
    return NextResponse.json({ error: "Failed to read file" }, { status: 500 });
  }
}
