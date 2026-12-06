import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { getActiveUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { rateLimitedResponse } from "@/lib/shared/api-response";
import {
  ALLOWED_INVOICE_MIMES,
  MAX_UPLOAD_BYTES,
  sanitizeUploadFilename,
} from "@/lib/shared/constants";
import { processUploadedInvoice } from "@/lib/services/pipeline";

const ALLOWED_MIME_TYPES = ALLOWED_INVOICE_MIMES;
const MAX_BYTES = MAX_UPLOAD_BYTES;
const sanitizeFilename = sanitizeUploadFilename;

export async function POST(request: Request) {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (
      user.role !== "FINANCE_REVIEWER" &&
      user.role !== "FINANCE_MANAGER" &&
      user.role !== "ADMIN"
    ) {
      return NextResponse.json(
        { error: "Current role is not authorized to upload invoices." },
        { status: 403 }
      );
    }
    const rl = checkRateLimit(`upload:invoice:${user.id}`, 40, 60_000);
    if (!rl.allowed) {
      return rateLimitedResponse(rl.retryAfterSec);
    }
    const formData = await request.formData();
    const file = formData.get("file");

    let buffer: Buffer;
    let originalName: string;
    let mimeType: string;

    if (file instanceof File) {
      if (file.size === 0) {
        return NextResponse.json({ error: "Uploaded file is empty." }, { status: 400 });
      }
      if (file.size > MAX_BYTES) {
        return NextResponse.json(
          { error: "File exceeds maximum 10 MB upload limit." },
          { status: 400 }
        );
      }

      const lower = file.name.toLowerCase();
      const inferredMime =
        file.type ||
        (lower.endsWith(".pdf")
          ? "application/pdf"
          : lower.endsWith(".png")
            ? "image/png"
            : lower.endsWith(".webp")
              ? "image/webp"
              : lower.endsWith(".jpg") || lower.endsWith(".jpeg")
                ? "image/jpeg"
                : "");

      if (!ALLOWED_MIME_TYPES.has(inferredMime)) {
        return NextResponse.json(
          {
            error: "Unsupported file format. Please upload a PDF, PNG, JPG, or WEBP invoice.",
          },
          { status: 400 }
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      buffer = Buffer.from(arrayBuffer);
      originalName = file.name;
      mimeType = inferredMime;
    } else {
      return NextResponse.json({ error: "No invoice file provided." }, { status: 400 });
    }

    const uploadsDir = path.join(process.cwd(), "uploads");
    fs.mkdirSync(uploadsDir, { recursive: true });
    const storedName = `${Date.now()}-${sanitizeFilename(originalName)}`;
    const relativePath = `uploads/${storedName}`;
    fs.writeFileSync(path.join(process.cwd(), relativePath), buffer);

    const result = await processUploadedInvoice({
      buffer,
      fileName: originalName,
      filePath: relativePath,
      mimeType,
      organizationId: user.organizationId,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error("Upload processing error:", err);
    const message = err instanceof Error ? err.message : "Failed to process invoice upload.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
