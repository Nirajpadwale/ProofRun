import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { getActiveUser } from "@/lib/auth";
import { processUploadedInvoice } from "@/lib/services/pipeline";
import { DEMO_INVOICE_SPECS, buildSimplePdfBuffer } from "@/lib/demo-pdf-generator";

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
    const formData = await request.formData();
    const file = formData.get("file");
    const demoId = formData.get("demoId");

    let buffer: Buffer;
    let originalName: string;
    let mimeType: string;

    if (typeof demoId === "string" && demoId.trim().length > 0 && !(file instanceof File)) {
      const spec = DEMO_INVOICE_SPECS.find((s) => s.id === demoId.trim());
      if (!spec) {
        return NextResponse.json({ error: "Unknown demo invoice preset." }, { status: 400 });
      }
      const demoFilePath = path.join(process.cwd(), "public", "demo-invoices", spec.fileName);
      buffer = fs.existsSync(demoFilePath)
        ? fs.readFileSync(demoFilePath)
        : buildSimplePdfBuffer(spec.lines);
      originalName = spec.fileName;
      mimeType = "application/pdf";
    } else if (file instanceof File) {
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
        { error: "No invoice file or demo preset provided." },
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
