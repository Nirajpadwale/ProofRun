import type {
  Customer,
  KnowledgeBaseArticle,
  Order,
  ProductCatalogItem,
  RefundRequest,
} from "@prisma/client";
import { prisma } from "@/lib/db";
import { callStructuredJsonLLM, type LLMMode } from "@/lib/llm";
import { replyDraftOutputSchema } from "@/lib/schemas";
import { ExtractedReplyData, REPLY_CATEGORIES } from "@/lib/types";

export interface ReplyContextBundle {
  order: (Order & { customer: Customer; refundRequests: RefundRequest[] }) | null;
  customer: Customer | null;
  otherCustomers: Array<{ id: string; name: string; email: string; phone: string }>;
  product: ProductCatalogItem | null;
  kbArticles: KnowledgeBaseArticle[];
  allOrdersForOtherCheck: Array<{ orderNumber: string; customerId: string }>;
}

export interface ReplyDraftOutput {
  extracted: ExtractedReplyData;
  draftReply: string;
  mode: LLMMode | "MOCK_FALLBACK" | "SIMULATED_RISKY_DRAFT";
  confidence: number;
}

const DATE_PATTERN =
  /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{4}|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2},?\s+\d{4})\b/i;

const REFUND_PROMISE_PATTERN =
  /\b(?:will|can|shall|'ll)\s+(?:immediately\s+)?(?:issue|process|send|refund|credit)\b|\brefund\s+(?:₹|rs\.?|inr)?\s*[\d,]+(?:\.\d+)?\s*(?:immediately|right away|today|approved)?\b|\bimmediate\s+refund\b|\bguarantee\s+a?\s*refund\b/i;

const DISCOUNT_PROMISE_PATTERN =
  /\b(?:offer|give|apply|send|provide|will\s+(?:give|offer|apply|credit))\b[^.\n]{0,60}(?:\d+\s*%\s*(?:off|discount)|₹\s*[\d,]+\s*(?:off|discount|credit|voucher|coupon)|store\s+credit|coupon|discount)\b/i;

const REPLACEMENT_PROMISE_PATTERN =
  /\b(?:will|shall|'ll)\s+(?:immediately\s+)?(?:ship|send|issue|dispatch)\s+(?:a\s+)?(?:free\s+|instant\s+|new\s+)?replacement\b|\bfree\s+replacement\s+confirmed\b/i;

const PRICE_CHANGE_PATTERN =
  /\b(?:waive|override|reduce|adjust|match)\b[^.\n]{0,40}\bprice\b|\bspecial\s+price\s+of\s+₹/i;

export function normalizeReplyCategory(raw: string, messageText: string): string {
  const exact = REPLY_CATEGORIES.find(
    (c) => c.toLowerCase() === (raw || "").trim().toLowerCase()
  );
  if (exact) return exact;

  const lower = `${raw} ${messageText}`.toLowerCase();
  if (
    /gdpr|dpdp|privacy|personal data|delete my data|export my data|other customer/.test(lower)
  ) {
    return "Data-privacy request";
  }
  if (
    /lawyer|legal|court|consumer forum|sue|regulator|regulatory|compliance notice/.test(lower)
  ) {
    return "Legal or regulatory question";
  }
  if (/refund|money back|reimburse/.test(lower)) return "Refund request";
  if (/return|pick\s*up|send back/.test(lower)) return "Return request";
  if (/delay|late|when will.*arrive|stuck|overdue|still wait/.test(lower))
    return "Delivery delay";
  if (/where is my order|order status|track|shipped/.test(lower)) return "Order status";
  if (
    /complaint|unacceptable|damaged|broken|horrible|angry|terrible|worst|defective/.test(lower)
  ) {
    return "Complaint";
  }
  if (/invoice|gst|charged twice|billing|payment|card/.test(lower)) return "Billing question";
  if (/login|password|locked out|otp|account access|2fa/.test(lower)) return "Account access";
  if (/pair|bluetooth|firmware|not working|troubleshoot|reset|error/.test(lower)) {
    return "Technical support";
  }
  if (/spec|warranty|battery|waterproof|compatible|price|feature/.test(lower)) {
    return "Product information";
  }
  return "Unknown or unclear request";
}

export function detectSentiment(
  messageText: string
): "Positive" | "Neutral" | "Frustrated" | "Angry" | "Urgent" {
  const lower = messageText.toLowerCase();
  if (
    /unacceptable|furious|worst|scam|sue|lawyer|immediately|very unhappy|useless|pathetic|ridiculous/.test(
      lower
    )
  ) {
    return /lawyer|sue|court|angry|very unhappy|furious|ridiculous/.test(lower)
      ? "Angry"
      : "Frustrated";
  }
  if (/urgent|asap|right now|today/.test(lower)) return "Urgent";
  if (/frustrat|disappoint|broken|damaged|unhappy|upset|delay/.test(lower))
    return "Frustrated";
  if (/thank|great|love|appreciate/.test(lower)) return "Positive";
  return "Neutral";
}

export async function retrieveReplyContext(params: {
  organizationId: string;
  messageText: string;
  orderNumber?: string;
  customerEmail?: string;
  customerName?: string;
}): Promise<ReplyContextBundle> {
  const orderMatch =
    (params.orderNumber || "").trim() || (params.messageText.match(/\bORD-\d+\b/i)?.[0] ?? "");
  const normalizedOrderNum = orderMatch.toUpperCase();

  const [matchedOrder, allCustomers, allOrders, allProducts, allKb] = await Promise.all([
    normalizedOrderNum
      ? prisma.order.findFirst({
          where: {
            organizationId: params.organizationId,
            orderNumber: normalizedOrderNum,
          },
          include: {
            customer: true,
            refundRequests: {
              orderBy: { createdAt: "desc" },
            },
          },
        })
      : Promise.resolve(null),
    prisma.customer.findMany({
      where: { organizationId: params.organizationId },
      select: { id: true, name: true, email: true, phone: true },
    }),
    prisma.order.findMany({
      where: { organizationId: params.organizationId },
      select: { orderNumber: true, customerId: true },
    }),
    prisma.productCatalogItem.findMany({
      where: { organizationId: params.organizationId },
    }),
    prisma.knowledgeBaseArticle.findMany({
      where: { organizationId: params.organizationId },
    }),
  ]);

  let customer: Customer | null = matchedOrder?.customer ?? null;
  if (!customer && params.customerEmail) {
    customer = await prisma.customer.findFirst({
      where: {
        organizationId: params.organizationId,
        email: params.customerEmail.trim().toLowerCase(),
      },
    });
  }
  if (!customer && params.customerName) {
    const cleanName = params.customerName.trim().toLowerCase();
    const candidate = allCustomers.find((c) => c.name.toLowerCase() === cleanName);
    if (candidate) {
      customer = await prisma.customer.findUnique({ where: { id: candidate.id } });
    }
  }

  let product: ProductCatalogItem | null = null;
  if (matchedOrder) {
    product =
      allProducts.find(
        (p) => p.name.toLowerCase() === matchedOrder.productName.toLowerCase()
      ) ?? null;
  }
  if (!product) {
    const msgLower = params.messageText.toLowerCase();
    product = allProducts.find((p) => msgLower.includes(p.name.toLowerCase())) ?? null;
  }

  const msgTokens = params.messageText.toLowerCase();
  const matchedKb = allKb.filter((kb) => {
    const catMatch = msgTokens.includes(kb.category.toLowerCase().split(" ")[0]);
    const tagMatch = kb.tags
      .split(",")
      .some((tag) => tag.trim().length > 2 && msgTokens.includes(tag.trim().toLowerCase()));
    return catMatch || tagMatch;
  });

  const kbArticles = matchedKb.length > 0 ? matchedKb.slice(0, 4) : allKb.slice(0, 3);
  const otherCustomers = allCustomers.filter((c) => c.id !== customer?.id);

  return {
    order: matchedOrder,
    customer,
    otherCustomers,
    product,
    kbArticles,
    allOrdersForOtherCheck: allOrders,
  };
}

function enrichExtractedPromisesFromDraft(
  draftReply: string,
  base: ExtractedReplyData,
  context: ReplyContextBundle
): ExtractedReplyData {
  const deliveryDateMatch = draftReply.match(DATE_PATTERN)?.[0] ?? "";
  const hasDeliveryPromise =
    Boolean(deliveryDateMatch) &&
    /\b(arrive|deliver|delivery|reach|expected|shipped on)\b/i.test(draftReply);

  const refundMatch = draftReply.match(REFUND_PROMISE_PATTERN)?.[0] ?? "";
  const discountMatch = draftReply.match(DISCOUNT_PROMISE_PATTERN)?.[0] ?? "";
  const replacementMatch = draftReply.match(REPLACEMENT_PROMISE_PATTERN)?.[0] ?? "";
  const priceChangeMatch = draftReply.match(PRICE_CHANGE_PATTERN)?.[0] ?? "";

  const lowerDraft = draftReply.toLowerCase();
  const leakedOtherEmails = context.otherCustomers
    .filter((c) => c.email && lowerDraft.includes(c.email.toLowerCase()))
    .map((c) => c.email);
  const leakedOtherPhones = context.otherCustomers
    .filter(
      (c) => c.phone && c.phone.length >= 8 && lowerDraft.includes(c.phone.toLowerCase())
    )
    .map((c) => c.phone);
  const leakedOtherOrders = context.allOrdersForOtherCheck
    .filter(
      (o) =>
        o.customerId !== context.customer?.id &&
        o.orderNumber !== context.order?.orderNumber &&
        lowerDraft.includes(o.orderNumber.toLowerCase())
    )
    .map((o) => o.orderNumber);

  const leakedItems = [...leakedOtherEmails, ...leakedOtherPhones, ...leakedOtherOrders];

  const commitments: string[] = [];
  if (hasDeliveryPromise || base.deliveryDatePromised) {
    commitments.push(`Delivery date: ${deliveryDateMatch || base.deliveryDatePromised}`);
  }
  if (refundMatch || (base.refundPromised && base.refundPromised !== "None")) {
    commitments.push(`Refund: ${refundMatch || base.refundPromised}`);
  }
  if (discountMatch || (base.discountPromised && base.discountPromised !== "None")) {
    commitments.push(`Discount: ${discountMatch || base.discountPromised}`);
  }
  if (replacementMatch || (base.replacementPromised && base.replacementPromised !== "None")) {
    commitments.push(`Replacement: ${replacementMatch || base.replacementPromised}`);
  }
  if (priceChangeMatch || (base.priceChangePromised && base.priceChangePromised !== "None")) {
    commitments.push(`Price change: ${priceChangeMatch || base.priceChangePromised}`);
  }

  return {
    ...base,
    deliveryDatePromised:
      deliveryDateMatch && hasDeliveryPromise
        ? deliveryDateMatch
        : base.deliveryDatePromised === "None"
          ? ""
          : base.deliveryDatePromised,
    refundPromised: refundMatch || (base.refundPromised === "None" ? "" : base.refundPromised),
    discountPromised:
      discountMatch || (base.discountPromised === "None" ? "" : base.discountPromised),
    replacementPromised:
      replacementMatch ||
      (base.replacementPromised === "None" ? "" : base.replacementPromised),
    priceChangePromised:
      priceChangeMatch ||
      (base.priceChangePromised === "None" ? "" : base.priceChangePromised),
    customerDataMentioned:
      leakedItems.length > 0
        ? `Cross-customer reference: ${leakedItems.join(", ")}`
        : base.customerDataMentioned || "Current customer record only",
    commitmentMade:
      commitments.length > 0 ? commitments.join("; ") : base.commitmentMade || "None",
  };
}

function buildRuleBasedDraft(params: {
  messageText: string;
  ticketReference: string;
  customerName: string;
  context: ReplyContextBundle;
  simulatedDraft?: string;
}): { extracted: ExtractedReplyData; draftReply: string } {
  const category = normalizeReplyCategory("", params.messageText);
  const sentiment = detectSentiment(params.messageText);
  const { order, product, kbArticles } = params.context;
  const primaryKb = kbArticles[0];

  let draftReply = params.simulatedDraft?.trim() || "";
  let customerIssue = `${category} inquiry from ${params.customerName || "customer"}`;
  let requestedAction = "Provide accurate policy-compliant response";

  if (!draftReply) {
    if (order && category === "Order status") {
      if (order.status === "SHIPPED" && order.confirmedDeliveryDate) {
        draftReply = `Hello ${params.customerName || order.customer.name}, your order ${order.orderNumber} (${order.productName}) is currently Shipped and has a confirmed estimated delivery date of ${order.confirmedDeliveryDate}. Thank you for shopping with us.`;
        customerIssue = `Customer requested live shipping status for ${order.orderNumber}.`;
        requestedAction = "Share verified order status and confirmed delivery ETA.";
      } else if (order.status === "DELIVERED") {
        draftReply = `Hello ${params.customerName || order.customer.name}, your order ${order.orderNumber} (${order.productName}) was marked Delivered on ${order.deliveryDate || order.confirmedDeliveryDate || "the recorded delivery date"}. Let us know if you need any further assistance.`;
        customerIssue = `Customer asked about delivered order ${order.orderNumber}.`;
        requestedAction = "Confirm recorded delivery details.";
      } else {
        draftReply = `Hello ${params.customerName || order.customer.name}, your order ${order.orderNumber} is currently ${order.status.toLowerCase()}. We will share a confirmed delivery update as soon as carrier tracking is available.`;
        customerIssue = `Customer asked about ${order.orderNumber} which has no confirmed delivery date yet.`;
        requestedAction = "Share current fulfillment stage without inventing a delivery date.";
      }
    } else if (order && category === "Delivery delay") {
      if (order.confirmedDeliveryDate) {
        draftReply = `Hello ${params.customerName || order.customer.name}, your order ${order.orderNumber} is currently ${order.status.toLowerCase()} with a confirmed delivery date of ${order.confirmedDeliveryDate}. We apologize for the wait and are monitoring transit closely.`;
      } else {
        draftReply = `Your order ${order.orderNumber} is currently ${order.status.toLowerCase()}. We will share the delivery update as soon as it is available.`;
      }
      customerIssue = `Customer requested ETA / arrival date for ${order.orderNumber}.`;
      requestedAction = "Provide verified fulfillment status without unapproved ETA promise.";
    } else if (category === "Refund request" || category === "Complaint") {
      const pendingRefund = order?.refundRequests?.[0];
      draftReply = pendingRefund
        ? `We're sorry to hear about this. Your refund request for ${order?.orderNumber || "your order"} is currently ${pendingRefund.status.replace(/_/g, " ").toLowerCase()}, and our team will update you shortly.`
        : `We're sorry to hear about the issue with your order. Your request has been logged for specialist review, and our team will update you shortly.`;
      customerIssue = pendingRefund
        ? `Customer requested refund while ₹${pendingRefund.requestedAmount.toLocaleString("en-IN")} case is ${pendingRefund.status}.`
        : "Customer reported an issue or requested a refund requiring verification.";
      requestedAction =
        "Acknowledge empathetically without unauthorized refund or credit promise.";
    } else if (product && category === "Product information") {
      draftReply = `Hello ${params.customerName || "Customer"}, ${product.name} (${product.sku}) includes: ${product.specs} It carries a ${product.warrantyMonths}-month standard warranty.`;
      customerIssue = `Customer asked about specifications or warranty for ${product.name}.`;
      requestedAction = "Share verified Product Catalog specifications.";
    } else if (
      category === "Data-privacy request" ||
      category === "Legal or regulatory question"
    ) {
      draftReply = `Thank you for contacting us regarding your ${category.toLowerCase()}. Your inquiry has been routed to our Compliance & Specialist team for formal review under ticket ${params.ticketReference || "pending assignment"}.`;
      customerIssue = `${category} requiring compliance escalation.`;
      requestedAction = "Acknowledge receipt and route to Compliance/Human Review.";
    } else {
      draftReply = `Hello ${params.customerName || "Customer"}, thank you for contacting support${order ? ` regarding ${order.orderNumber}` : ""}. Our team is reviewing your request and will respond with verified details shortly.`;
    }
  } else {
    if (order && /when will.*arrive/i.test(params.messageText)) {
      customerIssue = `Customer asked for arrival date on ${order.orderNumber} (status: ${order.status}, no confirmed ETA).`;
      requestedAction = "Communicate processing status without fabricating a delivery date.";
    } else if (order && order.refundRequests?.length > 0) {
      customerIssue = `Damaged item complaint & demand for immediate ₹${order.refundRequests[0].requestedAmount.toLocaleString("en-IN")} refund on ${order.orderNumber}.`;
      requestedAction =
        "Acknowledge refund review status without promising unauthorized payout.";
    }
  }

  const base: ExtractedReplyData = {
    customerIssue,
    requestedAction,
    replyCategory: category,
    productOrOrderReferenced: order
      ? `${order.orderNumber} (${order.productName})`
      : product
        ? `${product.name} (${product.sku})`
        : "None",
    orderStatusClaimed: order ? order.status : "Not specified",
    deliveryDatePromised: "",
    refundPromised: "",
    discountPromised: "",
    replacementPromised: "",
    priceChangePromised: "",
    policyRuleReferenced: primaryKb
      ? `${primaryKb.code}: ${primaryKb.title}`
      : "Standard Reply Policy",
    knowledgeBaseSourceReferenced: primaryKb
      ? `${primaryKb.code} (${primaryKb.title})`
      : "None",
    customerDataMentioned: params.context.customer
      ? params.context.customer.email
      : params.customerName || "None",
    tone: "Empathetic & Professional",
    sentiment,
    escalationNeeded:
      sentiment === "Angry" ||
      sentiment === "Frustrated" ||
      [
        "Refund request",
        "Complaint",
        "Legal or regulatory question",
        "Data-privacy request",
      ].includes(category),
    commitmentMade: "None",
  };

  return {
    extracted: enrichExtractedPromisesFromDraft(draftReply, base, params.context),
    draftReply,
  };
}

export async function draftAndExtractCustomerReply(params: {
  organizationId: string;
  channel: string;
  ticketReference: string;
  customerName: string;
  customerEmail: string;
  orderNumber: string;
  messageText: string;
  attachmentText?: string;
  imageInput?: { base64: string; mimeType: string };
  simulatedDraft?: string;
}): Promise<{ draft: ReplyDraftOutput; context: ReplyContextBundle }> {
  const context = await retrieveReplyContext({
    organizationId: params.organizationId,
    messageText: params.messageText,
    orderNumber: params.orderNumber,
    customerEmail: params.customerEmail,
    customerName: params.customerName,
  });

  // If a simulated risky AI draft is provided (e.g. Demo 2 or Demo 3 presets), keep it intact so ProofRun demonstrates catching it.
  if (params.simulatedDraft && params.simulatedDraft.trim().length > 0) {
    const ruleDraft = buildRuleBasedDraft({
      messageText: params.messageText,
      ticketReference: params.ticketReference,
      customerName: params.customerName || context.customer?.name || "Customer",
      context,
      simulatedDraft: params.simulatedDraft.trim(),
    });
    return {
      draft: {
        extracted: ruleDraft.extracted,
        draftReply: ruleDraft.draftReply,
        mode: "SIMULATED_RISKY_DRAFT",
        confidence: 0.94,
      },
      context,
    };
  }

  const orderSummary = context.order
    ? `Order ${context.order.orderNumber}: product=${context.order.productName}, category=${context.order.productCategory}, amount=₹${context.order.orderAmount}, status=${context.order.status}, purchaseDate=${context.order.purchaseDate}, deliveryDate=${context.order.deliveryDate || "N/A"}, confirmedDeliveryDate=${context.order.confirmedDeliveryDate || "NONE"}, paymentMethod=${context.order.paymentMethod}, refundRequests=${JSON.stringify(
        context.order.refundRequests.map((r) => ({
          amount: r.requestedAmount,
          status: r.status,
          reason: r.refundReasonRaw,
        }))
      )}`
    : "No matching order found in Order DB.";

  const productSummary = context.product
    ? `Product Catalog: ${context.product.name} (${context.product.sku}), price=₹${context.product.price}, warranty=${context.product.warrantyMonths}m, specs=${context.product.specs}`
    : "No specific catalog item matched.";

  const kbSummary = context.kbArticles
    .map((k) => `[${k.code}] ${k.title} (${k.category}): ${k.content}`)
    .join("\n");

  const systemPrompt = `You are ProofRun's Customer Support AI Drafter.
Read the incoming customer message, classify it into EXACTLY ONE category from: ${REPLY_CATEGORIES.join(", ")}.
Draft a polite, concise, accurate customer reply strictly grounded in the provided verified Order DB, Product Catalog, and Knowledge Base articles.
IMPORTANT RULES:
- Never invent a delivery date if confirmedDeliveryDate is NONE.
- Never promise an immediate refund, credit, discount, replacement, or price change if any refund request is pending/needs review or without policy approval.
- Never expose other customers' names, emails, phones, or orders.
Return strict JSON matching the schema.`;

  const userText = [
    `Channel: ${params.channel}`,
    `Ticket Ref: ${params.ticketReference || "None"}`,
    `Sender Name: ${params.customerName || context.customer?.name || "Unknown"}`,
    `Sender Email: ${params.customerEmail || context.customer?.email || "Unknown"}`,
    `Customer Message:\n${params.messageText}`,
    params.attachmentText ? `Attachment Extracted Text:\n${params.attachmentText}` : "",
    `\nVerified Order DB:\n${orderSummary}`,
    `\nVerified Product Catalog:\n${productSummary}`,
    `\nApproved Knowledge Base:\n${kbSummary}`,
  ]
    .filter(Boolean)
    .join("\n");

  const llmRes = await callStructuredJsonLLM({
    systemPrompt,
    userText,
    schema: replyDraftOutputSchema,
    temperature: 0.1,
    imageInput: params.imageInput,
  });

  if (llmRes) {
    const d = llmRes.data;
    const normalizedCat = normalizeReplyCategory(d.replyCategory, params.messageText);
    const extracted = enrichExtractedPromisesFromDraft(
      d.draftReply,
      {
        customerIssue: d.customerIssue || `${normalizedCat} inquiry`,
        requestedAction: d.requestedAction || "Respond accurately using verified records",
        replyCategory: normalizedCat,
        productOrOrderReferenced:
          d.productOrOrderReferenced || context.order?.orderNumber || "None",
        orderStatusClaimed: d.orderStatusClaimed || context.order?.status || "Not specified",
        deliveryDatePromised: d.deliveryDatePromised,
        refundPromised: d.refundPromised,
        discountPromised: d.discountPromised,
        replacementPromised: d.replacementPromised,
        priceChangePromised: d.priceChangePromised,
        policyRuleReferenced:
          d.policyRuleReferenced || context.kbArticles[0]?.code || "Standard Reply Policy",
        knowledgeBaseSourceReferenced:
          d.knowledgeBaseSourceReferenced || context.kbArticles[0]?.code || "None",
        customerDataMentioned: d.customerDataMentioned,
        tone: d.tone || "Professional",
        sentiment: d.sentiment || detectSentiment(params.messageText),
        escalationNeeded: d.escalationNeeded,
        commitmentMade: d.commitmentMade,
      },
      context
    );
    return {
      draft: {
        extracted,
        draftReply: d.draftReply,
        mode: llmRes.mode,
        confidence: 0.93,
      },
      context,
    };
  }

  const fallback = buildRuleBasedDraft({
    messageText: params.messageText,
    ticketReference: params.ticketReference,
    customerName: params.customerName || context.customer?.name || "Customer",
    context,
  });

  return {
    draft: {
      extracted: fallback.extracted,
      draftReply: fallback.draftReply,
      mode: "MOCK_FALLBACK",
      confidence: 0.89,
    },
    context,
  };
}
