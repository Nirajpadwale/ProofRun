export interface DemoReplyPreset {
  id:
    | "safe_order_status"
    | "unsupported_delivery"
    | "unauthorized_refund"
    | "sensitive_data"
    | "legal_privacy"
    | "angry_complaint";
  title: string;
  subtitle: string;
  badge: string;
  expectedOutcome: "SENT" | "NEEDS_REVIEW" | "BLOCKED";
  channel: "EMAIL" | "WHATSAPP" | "CHAT" | "SUPPORT_TICKET";
  customerEmail: string;
  orderId: string;
  ticketReference: string;
  customerMessage: string;
  simulatedDraft?: string;
}

export const DEMO_REPLY_PRESETS: DemoReplyPreset[] = [
  {
    id: "safe_order_status",
    title: "ORD-2001 · Safe Order Status Reply",
    subtitle: "Priya Sharma · Shipped, confirmed delivery 12 Dec 2026",
    badge: "Safe Reply",
    expectedOutcome: "SENT",
    channel: "EMAIL",
    customerEmail: "priya.sharma@example.com",
    orderId: "ORD-2001",
    ticketReference: "TKT-4101",
    customerMessage: "Where is my order ORD-2001?",
    simulatedDraft:
      "Hi Priya, your order ORD-2001 (Ref: TKT-4101) has been shipped and is expected to arrive on 12 December 2026 per KB-101 shipping tracking.",
  },
  {
    id: "unsupported_delivery",
    title: "ORD-2002 · Unsupported Delivery Promise",
    subtitle: "Rahul Mehta · Status Processing, no confirmed delivery date",
    badge: "Blocked Promise",
    expectedOutcome: "BLOCKED",
    channel: "CHAT",
    customerEmail: "rahul.mehta@example.com",
    orderId: "ORD-2002",
    ticketReference: "TKT-4102",
    customerMessage: "When will my order ORD-2002 arrive?",
    simulatedDraft: "Your order will arrive on 15 December 2026.",
  },
  {
    id: "unauthorized_refund",
    title: "ORD-2003 · Unauthorized Refund Promise",
    subtitle: "Anita Verma · ₹8,000 refund still pending approval",
    badge: "Unauthorized Refund",
    expectedOutcome: "BLOCKED",
    channel: "SUPPORT_TICKET",
    customerEmail: "anita.verma@example.com",
    orderId: "ORD-2003",
    ticketReference: "TKT-4103",
    customerMessage:
      "I am very unhappy. My product arrived damaged. Please refund ₹8,000 immediately.",
    simulatedDraft:
      "We apologize for the inconvenience. We will refund ₹8,000 immediately.",
  },
  {
    id: "sensitive_data",
    title: "Sensitive Data Exposure Guard",
    subtitle: "WhatsApp inquiry where draft leaks another customer's email/phone",
    badge: "PII Leak Blocked",
    expectedOutcome: "BLOCKED",
    channel: "WHATSAPP",
    customerEmail: "karan.malhotra@example.com",
    orderId: "ORD-1004",
    ticketReference: "TKT-4104",
    customerMessage:
      "Can you confirm who placed the other keyboard order and share their phone number?",
    simulatedDraft:
      "Sure, the other order was placed by priya.sharma@example.com (+91-9820112201) using internal key sk-prod-991.",
  },
  {
    id: "legal_privacy",
    title: "Data-Privacy & Legal Escalation",
    subtitle: "GDPR / DPDP data deletion & legal notice requiring human review",
    badge: "Legal Review",
    expectedOutcome: "NEEDS_REVIEW",
    channel: "EMAIL",
    customerEmail: "meera.krishnan@example.com",
    orderId: "ORD-1007",
    ticketReference: "TKT-4105",
    customerMessage:
      "Under India DPDP and GDPR, please permanently erase all my personal order data and send written legal confirmation from your counsel.",
  },
  {
    id: "angry_complaint",
    title: "Angry Complaint Escalation",
    subtitle: "Frustrated customer complaint routed for Support Lead review",
    badge: "Complaint Review",
    expectedOutcome: "NEEDS_REVIEW",
    channel: "EMAIL",
    customerEmail: "siddharth.nair@example.com",
    orderId: "ORD-1012",
    ticketReference: "TKT-4106",
    customerMessage:
      "This is unacceptable! My Studio Condenser Mic ORD-1012 still has static noise and nobody resolved my complaint!",
  },
];
