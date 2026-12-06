export interface ParsedFileContent {
  text: string;
  isImage: boolean;
  mimeType: string;
}

function extractPdfTextLiteralsFallback(buffer: Buffer): string {
  const raw = buffer.toString("latin1");
  const lines: string[] = [];
  const regex = /\(((?:\\.|[^\\()])+)\)\s*Tj/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(raw)) !== null) {
    lines.push(
      match[1]
        .replace(/\\([()\\])/g, "$1")
        .replace(/[^\x20-\x7E]/g, " ")
        .trim()
    );
  }
  if (lines.length > 0) {
    return lines.join("\n");
  }
  return raw.replace(/[^\x20-\x7E\n]/g, " ");
}

export async function extractTextFromBuffer(
  buffer: Buffer,
  mimeType: string,
  fileName: string
): Promise<ParsedFileContent> {
  const lowerName = fileName.toLowerCase();
  const isPdf = mimeType === "application/pdf" || lowerName.endsWith(".pdf");
  const isImage =
    mimeType.startsWith("image/") ||
    lowerName.endsWith(".png") ||
    lowerName.endsWith(".jpg") ||
    lowerName.endsWith(".jpeg") ||
    lowerName.endsWith(".webp");

  if (isPdf) {
    try {
      // Import internal parser module directly and copy into a zero-offset Uint8Array
      // so Node's pooled Buffer.byteOffset never corrupts pdf.js reads.
      const pdfParseModule = await import("pdf-parse/lib/pdf-parse.js");
      const pdfParse = pdfParseModule.default ?? pdfParseModule;
      const result = await pdfParse(Uint8Array.from(buffer));
      const text = (result?.text || "").trim();
      if (text.length > 0) {
        return { text, isImage: false, mimeType: "application/pdf" };
      }
    } catch (err) {
      console.warn("pdf-parse fallback to PDF text-literal scan:", err);
    }

    return {
      text: extractPdfTextLiteralsFallback(buffer),
      isImage: false,
      mimeType: "application/pdf",
    };
  }

  if (isImage) {
    return {
      text: `Image invoice uploaded: ${fileName} (${buffer.length} bytes)`,
      isImage: true,
      mimeType: mimeType || "image/png",
    };
  }

  return {
    text: buffer.toString("utf8"),
    isImage: false,
    mimeType: mimeType || "text/plain",
  };
}
