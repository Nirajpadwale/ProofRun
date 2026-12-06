/** Maximum allowed upload payload size in bytes (10 MB). */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** Allowed MIME types for invoice documents. */
export const ALLOWED_INVOICE_MIMES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

/** Allowed MIME types for refund proof uploads. */
export const ALLOWED_PROOF_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "application/pdf",
]);

/** Allowed MIME types for customer reply attachments. */
export const ALLOWED_REPLY_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "application/pdf",
  "text/plain",
]);

/**
 * Sanitizes an untrusted client filename for safe disk storage under `public/uploads`.
 */
export function sanitizeUploadFilename(name: string): string {
  const base = name.split(/[/\\]/).pop() || "upload";
  return base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 140) || "upload";
}
