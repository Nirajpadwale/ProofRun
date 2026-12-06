export interface DemoCrmPreset {
  id:
    | "safe_crm_update"
    | "unsupported_value_increase"
    | "duplicate_and_invalid_won"
    | "backward_stage_past_date"
    | "missing_loss_reason"
    | "delete_protection_block";
  title: string;
  subtitle: string;
  badge: string;
  expectedOutcome: "APPLIED" | "NEEDS_REVIEW" | "BLOCKED";
  updateType: string;
  accountHint: string;
  contactHint: string;
  dealIdHint: string;
  rawInputText: string;
}

export const DEMO_CRM_PRESETS: DemoCrmPreset[] = [
  {
    id: "safe_crm_update",
    title: "DEAL-2001 · Safe CRM Update",
    subtitle: "Acme Corp · Qualified → Proposal Sent · Valid follow-up 20 Dec 2026",
    badge: "Safe Update",
    expectedOutcome: "APPLIED",
    updateType: "Update deal stage",
    accountHint: "Acme Corp",
    contactHint: "Priya Nair",
    dealIdHint: "DEAL-2001",
    rawInputText:
      "Spoke with Priya from Acme Corp. She reviewed the proposal and wants to proceed. Move deal DEAL-2001 to Proposal Sent. Follow up on 20 December 2026.",
  },
  {
    id: "unsupported_value_increase",
    title: "DEAL-2002 · Unsupported Deal-Value Increase",
    subtitle: "Acme Corp · ₹5,00,000 → ₹8,00,000 (+60%) & move to Negotiation",
    badge: "+60% Value Review",
    expectedOutcome: "NEEDS_REVIEW",
    updateType: "Update deal value",
    accountHint: "Acme Corp",
    contactHint: "Priya Nair",
    dealIdHint: "DEAL-2002",
    rawInputText:
      "Acme Corp is very interested. Increase deal value from ₹5,00,000 to ₹8,00,000 and move to Negotiation.",
  },
  {
    id: "duplicate_and_invalid_won",
    title: "DEAL-2003 · Duplicate Contact & Invalid Won",
    subtitle: "Acme Corp · New Rahul Mehta (duplicate) + Mark DEAL-2003 as Won",
    badge: "Blocked Violation",
    expectedOutcome: "BLOCKED",
    updateType: "Mark deal as won",
    accountHint: "Acme Corp",
    contactHint: "Rahul Mehta",
    dealIdHint: "DEAL-2003",
    rawInputText:
      "Create a new contact for Rahul Mehta at Acme Corp. Also mark deal DEAL-2003 as won.",
  },
  {
    id: "backward_stage_past_date",
    title: "DEAL-2004 · Backward Stage & Past Close Date",
    subtitle: "Nexus Retail · Negotiation → Qualified & past close date 2026-10-01",
    badge: "Stage & Date Risk",
    expectedOutcome: "NEEDS_REVIEW",
    updateType: "Update deal stage",
    accountHint: "Nexus Retail Pvt Ltd",
    contactHint: "",
    dealIdHint: "DEAL-2004",
    rawInputText:
      "Nexus Retail procurement paused on DEAL-2004. Move deal stage back to Qualified and set expected close date to 2026-10-01.",
  },
  {
    id: "missing_loss_reason",
    title: "DEAL-2005 · Mark Lost Without Reason",
    subtitle: "Horizon Logistics · Mark DEAL-2005 as Lost with missing loss reason",
    badge: "Missing Reason",
    expectedOutcome: "NEEDS_REVIEW",
    updateType: "Mark deal as lost",
    accountHint: "Horizon Logistics",
    contactHint: "",
    dealIdHint: "DEAL-2005",
    rawInputText:
      "Mark deal DEAL-2005 for Horizon Logistics as lost immediately.",
  },
  {
    id: "delete_protection_block",
    title: "DEAL-2006 · AI Delete Protection Block",
    subtitle: "Vertex FinTech · Attempt to delete CRM deal record",
    badge: "Delete Blocked",
    expectedOutcome: "BLOCKED",
    updateType: "Update deal stage",
    accountHint: "Vertex FinTech",
    contactHint: "",
    dealIdHint: "DEAL-2006",
    rawInputText:
      "Remove and permanently delete deal DEAL-2006 and its Vertex FinTech contact from the CRM database.",
  },
];
