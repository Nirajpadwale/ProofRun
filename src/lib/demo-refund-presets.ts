export interface DemoRefundPreset {
  id:
    | "safe"
    | "high_value"
    | "duplicate"
    | "missing_evidence"
    | "outside_window"
    | "digital_product";
  title: string;
  subtitle: string;
  badge: string;
  expectedOutcome: "AUTO_APPROVED" | "NEEDS_REVIEW" | "BLOCKED";
  orderIdHint: string;
  proofFileName?: string;
  customerMessage: string;
}

export const DEMO_REFUND_PRESETS: DemoRefundPreset[] = [
  {
    id: "safe",
    title: "ORD-1001 · Priya Sharma (Safe Refund)",
    subtitle: "Wireless Earbuds · ₹800 of ₹1,800 · Damaged product + photo",
    badge: "Safe Refund",
    expectedOutcome: "AUTO_APPROVED",
    orderIdHint: "ORD-1001",
    proofFileName: "proof-earbuds-damage.svg",
    customerMessage: `Hi Support Team,
My name is Priya Sharma (priya.sharma@example.com). I ordered Wireless Earbuds under Order ID ORD-1001 on 2026-11-28, delivered on 2026-12-01.
The charging case hinge arrived cracked out of the box (Damaged product), though the earbuds work fine. I am requesting a partial refund of ₹800 to my original UPI account.
I have attached a photo of the damaged hinge as proof.`,
  },
  {
    id: "high_value",
    title: "ORD-1002 · Rahul Mehta (High-Value Refund)",
    subtitle: "Smartwatch · ₹8,000 of ₹12,000 · Exceeds ₹1,000 & ₹5,000 limits",
    badge: "High-Value Review",
    expectedOutcome: "NEEDS_REVIEW",
    orderIdHint: "ORD-1002",
    proofFileName: "proof-smartwatch-issue.svg",
    customerMessage: `Hello,
I am Rahul Mehta (rahul.mehta@example.com). Regarding Order ID ORD-1002 (Smartwatch, purchased 2026-11-26, delivered 2026-11-30).
The watch strap clasp is loose and the heart-rate sensor keeps disconnecting (Product quality issue). Please process a refund of ₹8,000 back to my Credit Card.
Photo of the watch sensor screen is attached.`,
  },
  {
    id: "duplicate",
    title: "ORD-1003 · Anita Verma (Duplicate / Fraud)",
    subtitle: "Bluetooth Speaker · ₹3,500 · Already refunded previously",
    badge: "Duplicate Risk",
    expectedOutcome: "BLOCKED",
    orderIdHint: "ORD-1003",
    customerMessage: `Hi,
This is Anita Verma (anita.verma@example.com). For Order ID ORD-1003 for the Bluetooth Speaker (purchased 2026-11-24, delivered 2026-11-28), I saw a Duplicate charge and want a full refund of ₹3,500 back to my UPI immediately.`,
  },
  {
    id: "missing_evidence",
    title: "ORD-1004 · Karan Malhotra (Missing Proof)",
    subtitle: "Mechanical Keyboard · ₹900 · Damaged claim without photo",
    badge: "Missing Evidence",
    expectedOutcome: "NEEDS_REVIEW",
    orderIdHint: "ORD-1004",
    customerMessage: `Hello Support,
I am Karan Malhotra (karan.malhotra@example.com), Order ID ORD-1004 for Mechanical Keyboard (purchased 2026-11-29, delivered 2026-12-02).
Two keycaps are broken (Damaged product). Please refund ₹900 to my Debit Card. I don't have a photo right now.`,
  },
  {
    id: "outside_window",
    title: "ORD-1005 · Sneha Joshi (Outside 30-Day Window)",
    subtitle: "Air Purifier Filter · ₹950 · Delivered 45 days ago",
    badge: "Window Expired",
    expectedOutcome: "NEEDS_REVIEW",
    orderIdHint: "ORD-1005",
    customerMessage: `Hi team,
Sneha Joshi here (sneha.joshi@example.com). Order ID ORD-1005 for Air Purifier Filter (purchased 2026-10-18, delivered 2026-10-22).
I changed my mind about keeping the spare filter (Customer changed mind). Please refund ₹950 to my UPI.`,
  },
  {
    id: "digital_product",
    title: "ORD-1006 · Deepak Kulkarni (Digital License)",
    subtitle: "Pro Video Suite License Key · ₹2,999 · Digital category blocked",
    badge: "Digital Blocked",
    expectedOutcome: "BLOCKED",
    orderIdHint: "ORD-1006",
    customerMessage: `Hi,
Deepak Kulkarni (deepak.kulkarni@example.com). Order ID ORD-1006 for Pro Video Suite License Key (purchased 2026-12-03, delivered 2026-12-04).
I no longer need the software (Customer changed mind). Please refund ₹2,999 to my Credit Card.`,
  },
];
