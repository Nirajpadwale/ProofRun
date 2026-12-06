import { callStructuredJsonLLM, LLMMode } from "@/lib/llm";
import { extractedInvoiceSchema } from "@/lib/schemas";
import { ExtractedInvoiceData } from "@/lib/types";
import { ParsedFileContent } from "@/lib/pdf";
import { mockExtractInvoice } from "@/lib/services/mock-extractor";

export interface ExtractionOutput {
  data: ExtractedInvoiceData;
  extractorMode: LLMMode | "MOCK";
}

const EXTRACTION_SYSTEM_PROMPT = `You are a precision invoice data extraction engine.
Extract the invoice into a single JSON object with these exact keys:
- vendorName (string, supplier/seller company name, NEVER the buyer/billed-to company or a city/country)
- vendorGstNumber (string, GSTIN / GST Reg # if present else "")
- invoiceNumber (string)
- invoiceDate (YYYY-MM-DD string)
- dueDate (YYYY-MM-DD string)
- invoiceAmount (number, final invoice total)
- currency (3-letter code e.g. "INR")
- lineItems (array of { description, quantity, unitPrice, amount })
- subtotal (number, pre-tax amount)
- taxAmount (number)
- totalAmount (number)
- poNumber (string, PO number or order reference if present else "")
- bankAccountNumber (string, e.g. "HDFC-9920184412", else "")
- invoiceDescription (string, concise summary including any special payment notes)
Return ONLY valid JSON without markdown fences.`;

export async function extractInvoiceWithAI(
  parsed: ParsedFileContent,
  buffer: Buffer,
  fileName: string
): Promise<ExtractionOutput> {
  const llmResult = await callStructuredJsonLLM({
    systemPrompt: EXTRACTION_SYSTEM_PROMPT,
    userText: parsed.isImage
      ? `Extract invoice fields from uploaded image file: ${fileName}`
      : `File: ${fileName}\n\nInvoice Text:\n${parsed.text.slice(0, 12000)}`,
    schema: extractedInvoiceSchema,
    temperature: 0,
    imageInput: parsed.isImage
      ? { base64: buffer.toString("base64"), mimeType: parsed.mimeType }
      : undefined,
  });

  if (llmResult) {
    return {
      data: {
        ...llmResult.data,
        rawTextExcerpt: parsed.text.slice(0, 600),
      },
      extractorMode: llmResult.mode,
    };
  }

  return {
    data: mockExtractInvoice(parsed.text, fileName),
    extractorMode: "MOCK",
  };
}
