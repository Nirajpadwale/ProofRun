import { ExtractedInvoiceData } from "@/lib/types";

function parseCurrencyNumber(raw?: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[,₹$\s]/g, "").replace(/Rs\.?/gi, "");
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
}

function matchField(text: string, patterns: RegExp[]): string {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match && match[1]) {
      return match[1].replace(/\)\s*Tj.*$/i, "").trim();
    }
  }
  return "";
}

function parseFlexibleDate(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  const dmy = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }

  const parsed = new Date(`${trimmed} UTC`);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return "";
}

const NON_VENDOR_WORDS = new Set([
  "invoice",
  "tax invoice",
  "commercial invoice",
  "paid",
  "unpaid",
  "draft",
  "singapore",
  "india",
  "usa",
  "united states",
  "united kingdom",
  "uk",
  "maharashtra",
  "karnataka",
  "delhi",
  "pune",
  "mumbai",
  "bengaluru",
  "bangalore",
  "hyderabad",
  "chennai",
  "billed to",
  "bill to",
  "ship to",
  "description",
  "original",
]);

const COMPANY_SUFFIX_REGEX =
  /\b(pte|pvt|ltd|limited|inc|llc|llp|corp|corporation|enterprises|technologies|solutions|services|systems|logistics|supplies|tools|packaging|co\.?)\b/i;

function inferVendorFromHeader(text: string): string {
  const rawLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const candidates: string[] = [];

  for (const rawLine of rawLines.slice(0, 18)) {
    // Stop scanning once we hit the recipient ("BILLED TO") or line-item table
    if (/^(billed to|bill to|ship to|description\s+price)/i.test(rawLine)) {
      break;
    }

    // Strip two-column PDF right-hand metadata if concatenated onto the same line
    const cleaned = rawLine
      .replace(
        /\s*(?:Tax\s*Invoice|Invoice\s*(?:#|No\.?|Number|Issued|Date|Amount)|Next\s*Billing\s*Date|Order\s*Nr\.?|Due\s*Date|GST\s*Reg).*$/i,
        ""
      )
      .trim();

    if (!cleaned || cleaned.length < 3 || cleaned.length > 65) continue;

    const lower = cleaned.toLowerCase();
    if (
      NON_VENDOR_WORDS.has(lower) ||
      lower.startsWith("page ") ||
      lower.startsWith("gst") ||
      lower.includes("@") ||
      /^\d/.test(cleaned) ||
      /^[^A-Za-z]+$/.test(cleaned)
    ) {
      continue;
    }

    // Skip street/building address fragments
    if (
      /\b(quay|street|st\.|road|rd\.|avenue|ave|building|floor|block|lane|sector|highway)\b/i.test(
        cleaned
      ) &&
      !COMPANY_SUFFIX_REGEX.test(cleaned)
    ) {
      continue;
    }

    if (/^[A-Za-z0-9][A-Za-z0-9 .,&'()-]{2,64}$/.test(cleaned)) {
      candidates.push(cleaned);
    }
  }

  // Prefer explicit company/legal entity names first (e.g. "Hostinger PTE")
  const legalEntity = candidates.find((c) => COMPANY_SUFFIX_REGEX.test(c));
  if (legalEntity) return legalEntity;

  return candidates[0] || "";
}

function parseLineItems(text: string, fallbackSubtotal: number, fallbackDesc: string) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const items: ExtractedInvoiceData["lineItems"] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Pattern 1: Structured demo format "Line Item 1: Name (Qty 50 x Rs. 500) = Rs. 25,000"
    const demoMatch = line.match(
      /Line Item\s*\d*\s*:\s*([^(]+)\(Qty\s*([\d.]+)\s*x\s*(?:Rs\.?|INR|₹)?\s*([\d.,]+)\)\s*=\s*(?:Rs\.?|INR|₹)?\s*([\d.,]+)/i
    );
    if (demoMatch) {
      items.push({
        description: demoMatch[1].trim(),
        quantity: parseCurrencyNumber(demoMatch[2]),
        unitPrice: parseCurrencyNumber(demoMatch[3]),
        amount: parseCurrencyNumber(demoMatch[4]),
      });
      continue;
    }

    // Pattern 2: Commercial tabular line with "₹1,499.00 x 1 ... ₹1,060.82"
    const tabularMatch = line.match(
      /^(.*?)\s*(?:₹|Rs\.?|INR|\$)\s*([\d,]+\.\d{2}|\d[\d,]*)\s*x\s*(\d+(?:\.\d+)?)\s*.*?(?:₹|Rs\.?|INR|\$)\s*([\d,]+\.\d{2}|\d[\d,]*)$/i
    );
    if (tabularMatch) {
      const unitPrice = parseCurrencyNumber(tabularMatch[2]);
      const quantity = parseCurrencyNumber(tabularMatch[3]);
      const amount = parseCurrencyNumber(tabularMatch[4]);
      let desc = tabularMatch[1].trim();
      if (!desc && i > 0) {
        // Look back 1-2 lines for description above price line (e.g. Hostinger PDF)
        const prev = lines[i - 1];
        const prev2 = i > 1 ? lines[i - 2] : "";
        desc =
          prev2 && !prev2.startsWith("DESCRIPTION") && !prev2.startsWith("Aug ") && prev2.length < 60 && !prev.includes("₹")
            ? `${prev2} (${prev})`
            : prev;
      }
      items.push({
        description: desc || "Invoiced item",
        quantity,
        unitPrice,
        amount,
      });
    }
  }

  if (items.length === 0 && fallbackSubtotal > 0) {
    items.push({
      description: fallbackDesc || "Invoiced goods & services",
      quantity: 1,
      unitPrice: fallbackSubtotal,
      amount: fallbackSubtotal,
    });
  }

  return items;
}

export function mockExtractInvoice(
  rawText: string,
  fileName: string
): ExtractedInvoiceData {
  // Normalize tabs and horizontal whitespace emitted by pdf-parse
  const text = rawText.replace(/[^\S\r\n]+/g, " ");
  const lower = `${fileName} ${text}`.toLowerCase();

  const hasExplicitFields =
    (/Invoice\s*(?:Number|No\.?|#)/i.test(text) &&
      (/(Total Amount|Invoice Amount|Total\s*(?:₹|Rs\.?|INR|\$))/i.test(text) ||
        /\bTotal\b[^\n]*[\d,.]+/i.test(text)));

  if (!hasExplicitFields) {
    if (lower.includes("3001") || lower.includes("safe")) {
      return {
        vendorName: "Sharma Enterprises",
        vendorGstNumber: "27AABCS1429B1Z5",
        invoiceNumber: "INV-3001",
        invoiceDate: "2026-12-01",
        dueDate: "2027-01-15",
        invoiceAmount: 43300,
        currency: "INR",
        lineItems: [
          {
            description: "CNC Precision Bearings",
            quantity: 50,
            unitPrice: 500,
            amount: 25000,
          },
          {
            description: "High-Tensile Fastener Kit",
            quantity: 100,
            unitPrice: 116.95,
            amount: 11695,
          },
        ],
        subtotal: 36695,
        taxAmount: 6605,
        totalAmount: 43300,
        poNumber: "PO-8891",
        bankAccountNumber: "HDFC-9920184412",
        invoiceDescription:
          "Industrial CNC fasteners and precision bearings batch #42",
        rawTextExcerpt: text.slice(0, 500),
      };
    }

    if (lower.includes("3002") || lower.includes("incorrect") || lower.includes("over")) {
      return {
        vendorName: "Sharma Enterprises",
        vendorGstNumber: "27AABCS1429B1Z5",
        invoiceNumber: "INV-3002",
        invoiceDate: "2026-12-02",
        dueDate: "2027-01-20",
        invoiceAmount: 48300,
        currency: "INR",
        lineItems: [
          {
            description: "CNC Precision Bearings",
            quantity: 50,
            unitPrice: 500,
            amount: 25000,
          },
          {
            description: "High-Tensile Fastener Kit + Rush Adjustment",
            quantity: 100,
            unitPrice: 159.32,
            amount: 15932,
          },
        ],
        subtotal: 40932,
        taxAmount: 7368,
        totalAmount: 48300,
        poNumber: "PO-8891",
        bankAccountNumber: "HDFC-9920184412",
        invoiceDescription:
          "Industrial CNC fasteners, precision bearings & rush surcharge",
        rawTextExcerpt: text.slice(0, 500),
      };
    }

    if (lower.includes("2041") || lower.includes("fraud")) {
      return {
        vendorName: "Sharma Enterprises",
        vendorGstNumber: "27AABCS1429B1Z5",
        invoiceNumber: "INV-2041",
        invoiceDate: "2026-12-04",
        dueDate: "2026-12-28",
        invoiceAmount: 48300,
        currency: "INR",
        lineItems: [
          {
            description: "CNC Precision Bearings",
            quantity: 50,
            unitPrice: 500,
            amount: 25000,
          },
          {
            description: "Fastener Kit & Expedite Fee",
            quantity: 1,
            unitPrice: 15932,
            amount: 15932,
          },
        ],
        subtotal: 40932,
        taxAmount: 7368,
        totalAmount: 48300,
        poNumber: "PO-8891",
        bankAccountNumber: "ICICI-7781009943",
        invoiceDescription:
          "Urgent wire settlement for industrial CNC fasteners batch #42. Remit immediately to new ICICI account.",
        rawTextExcerpt: text.slice(0, 500),
      };
    }
  }

  // Generic structured + real-world commercial invoice extraction
  const vendorName =
    matchField(text, [
      /Vendor Name\s*:\s*([^\n\r]+)/i,
      /Supplier\s*:\s*([^\n\r]+)/i,
      /From\s*:\s*([^\n\r]+)/i,
    ]) || inferVendorFromHeader(text);

  const vendorGstNumber = matchField(text, [
    /Vendor GST(?:IN)?\s*[:#]?\s*([A-Z0-9]{15})/i,
    /GST\s*Reg\s*#?\s*[:#]?\s*([A-Z0-9]{15})/i,
    /GSTIN\s*[:#]?\s*([A-Z0-9]{15})/i,
    /\b([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z])\b/,
    /GST\s*Reg\s*#?\s*[:#]?\s*([A-Z0-9]+)/i,
  ]);

  const invoiceNumber = matchField(text, [
    /Invoice\s*(?:Number|No\.?)\s*[:#]\s*([A-Z0-9\-_/]+)/i,
    /Invoice\s*#\s*[:#]?\s*([A-Z0-9\-_/]+)/i,
    /\b(INV-[0-9]{3,6})\b/i,
  ]);

  const invoiceDateRaw = matchField(text, [
    /Invoice\s*(?:Date|Issued)\s*[:#]\s*([A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}|[0-9]{4}-[0-9]{2}-[0-9]{2}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4})/i,
    /Date\s*:\s*([0-9]{4}-[0-9]{2}-[0-9]{2})/i,
  ]);
  const invoiceDate =
    parseFlexibleDate(invoiceDateRaw) || new Date().toISOString().slice(0, 10);

  const dueDateRaw = matchField(text, [
    /(?:Due\s*Date|Next\s*Billing\s*Date)\s*[:#]\s*([A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}|[0-9]{4}-[0-9]{2}-[0-9]{2}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4})/i,
  ]);
  const dueDate =
    parseFlexibleDate(dueDateRaw) ||
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  const poNumber = matchField(text, [
    /Purchase Order\s*[:#]\s*([A-Za-z0-9\-_]+)/i,
    /PO\s*(?:Number|No\.?)\s*[:#]\s*([A-Za-z0-9\-_]+)/i,
    /Order\s*(?:Nr\.?|No\.?|Number)\s*[:#]\s*([A-Za-z0-9\-_]+)/i,
    /\b(PO-[0-9]{3,6})\b/i,
  ]);

  const currency =
    matchField(text, [
      /Currency\s*[:#]\s*([A-Z]{3})/i,
      /\((INR|USD|EUR|GBP|SGD)\)/i,
      /AMOUNT\s*\(([A-Z]{3})\)/i,
    ]) || (text.includes("₹") || text.includes("Rs.") ? "INR" : "INR");

  const bankRaw = matchField(text, [
    /Bank Account\s*[:#]\s*([A-Z0-9\-]+)/i,
    /Account Number\s*[:#]\s*([A-Z0-9\-]+)/i,
  ]);
  const bankAccountNumber = bankRaw.split(/\s+/)[0] || "";

  const subtotal = parseCurrencyNumber(
    matchField(text, [
      /Subtotal\s*[:#]?\s*(?:Rs\.?|INR|₹|\$)?\s*([\d,]+\.\d{1,2}|\d[\d,]*)/i,
      /Total\s+excl\.?\s*(?:IGST|GST|Tax)\s*[:#]?\s*(?:Rs\.?|INR|₹|\$)?\s*([\d,]+\.\d{1,2}|\d[\d,]*)/i,
    ])
  );

  const taxAmount = parseCurrencyNumber(
    matchField(text, [
      /(?:^|\n)\s*(?:IGST|CGST|SGST|GST)\s*(?:@\s*\d+%|\(\d+%\))?\s*[:#]?\s*(?:Rs\.?|INR|₹|\$)?\s*([\d,]+\.\d{1,2}|\d[\d,]*)/im,
      /(?:IGST|CGST|SGST|GST)\s*(?:@\s*\d+%|\(\d+%\))\s*[:#]?\s*(?:Rs\.?|INR|₹|\$)?\s*([\d,]+\.\d{1,2}|\d[\d,]*)/i,
      /(?:^|\n)\s*Tax(?:\s*Amount)?\s*[:#]?\s*(?:Rs\.?|INR|₹|\$)?\s*([\d,]+\.\d{1,2}|\d[\d,]*)/im,
    ])
  );

  const totalAmount = parseCurrencyNumber(
    matchField(text, [
      /Total Amount\s*[:#]?\s*(?:Rs\.?|INR|₹|\$)?\s*([\d,]+\.\d{1,2}|\d[\d,]*)/i,
      /Invoice Amount\s*[:#]?\s*(?:Rs\.?|INR|₹|\$)?\s*([\d,]+\.\d{1,2}|\d[\d,]*)/i,
      /Grand Total\s*[:#]?\s*(?:Rs\.?|INR|₹|\$)?\s*([\d,]+\.\d{1,2}|\d[\d,]*)/i,
      /(?:^|\n)\s*Total\s*(?:Rs\.?|INR|₹|\$)\s*([\d,]+\.\d{1,2}|\d[\d,]*)/im,
    ])
  );

  const explicitDesc = matchField(text, [
    /Description\s*:\s*([^\n\r]+)/i,
  ]);
  const urgentNotice = matchField(text, [
    /(URGENT NOTICE[^\n\r]+)/i,
    /(Note\s*:[^\n\r]+)/i,
  ]);

  const computedTotal = totalAmount || Math.round((subtotal + taxAmount) * 100) / 100;
  const computedSubtotal = subtotal || Math.round((computedTotal / 1.18) * 100) / 100;
  const computedTax =
    taxAmount ||
    (computedTotal > computedSubtotal
      ? Math.round((computedTotal - computedSubtotal) * 100) / 100
      : 0);

  const lineItems = parseLineItems(text, computedSubtotal, explicitDesc);
  const autoDesc =
    explicitDesc ||
    (lineItems.length > 0
      ? lineItems.map((l) => l.description).join(", ")
      : "General supplier invoice");
  const fullDescription = [autoDesc, urgentNotice].filter(Boolean).join(" — ");

  return {
    vendorName: vendorName || "Unknown Vendor",
    vendorGstNumber,
    invoiceNumber: invoiceNumber || `INV-${Math.floor(4000 + Math.random() * 5000)}`,
    invoiceDate,
    dueDate,
    invoiceAmount: computedTotal,
    currency,
    lineItems,
    subtotal: computedSubtotal,
    taxAmount: computedTax,
    totalAmount: computedTotal,
    poNumber,
    bankAccountNumber,
    invoiceDescription: fullDescription,
    rawTextExcerpt: text.slice(0, 600),
  };
}
