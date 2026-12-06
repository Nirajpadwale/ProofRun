import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { getActiveUser } from "@/lib/auth";
import { processUploadedInvoice } from "@/lib/services/pipeline";

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

export async function POST(request: Request) {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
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
          { error: "Unsupported file format. Please upload a PDF, PNG, JPG, or WEBP invoice." },
          { status: 400 }
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      buffer = Buffer.from(arrayBuffer);
      originalName = file.name;
      mimeType = inferredMime;
    } else {
      return NextResponse.json(
        { error: "No invoice file provided." },
        { status: 400 }
      );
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
