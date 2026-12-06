import { prisma } from "@/lib/db";
import { ExtractedCrmUpdateData } from "@/lib/types";
import { CrmContextBundle } from "@/lib/services/crm-context";

export async function applyCrmMutation(params: {
  organizationId: string;
  extracted: ExtractedCrmUpdateData;
  context: CrmContextBundle;
  overrides?: {
    dealStage?: string;
    dealValue?: number;
    expectedCloseDate?: string;
    dealOwner?: string;
    nextAction?: string;
    notes?: string;
    lossReason?: string;
  };
}): Promise<{
  appliedSummary: string;
  accountId: string | null;
  contactId: string | null;
  dealId: string | null;
  afterSnapshot: Record<string, unknown>;
}> {
  const { organizationId, extracted, context, overrides } = params;

  const finalStage = (
    overrides?.dealStage ||
    extracted.dealStage ||
    context.deal?.stage ||
    "Qualified"
  ).trim();
  const finalValue =
    overrides?.dealValue !== undefined
      ? overrides.dealValue
      : (extracted.dealValue ?? context.deal?.dealValue ?? 0);
  const finalCloseDate =
    overrides?.expectedCloseDate ||
    extracted.expectedCloseDate ||
    context.deal?.expectedCloseDate ||
    "2026-12-31";
  const finalNextAction =
    overrides?.nextAction || extracted.nextAction || context.deal?.nextAction || "";
  const finalNotes = overrides?.notes || extracted.notes || context.deal?.notes || "";
  const finalLossReason =
    overrides?.lossReason || extracted.lossReason || context.deal?.lossReason || "";

  let resolvedOwnerId = context.deal?.ownerEmployeeId ?? context.proposedOwner?.id ?? null;
  if (overrides?.dealOwner) {
    const matchedOwner = context.allEmployees.find(
      (e) =>
        e.status === "ACTIVE" &&
        e.name.toLowerCase() === overrides.dealOwner!.trim().toLowerCase()
    );
    if (matchedOwner) resolvedOwnerId = matchedOwner.id;
  } else if (context.proposedOwner && context.proposedOwner.status === "ACTIVE") {
    resolvedOwnerId = context.proposedOwner.id;
  }

  let accountId = context.account?.id ?? null;
  let contactId = context.contact?.id ?? null;
  let dealId = context.deal?.id ?? null;

  if (!accountId && extracted.accountName && extracted.accountName !== "Unmatched Account") {
    const newAcc = await prisma.crmAccount.create({
      data: {
        organizationId,
        accountCode: `ACC-${Math.floor(200 + Math.random() * 799)}`,
        name: extracted.accountName,
        industry: "Enterprise Software",
        status: "ACTIVE",
      },
    });
    accountId = newAcc.id;
  }

  if (
    !contactId &&
    accountId &&
    (extracted.updateType === "Create new contact" ||
      extracted.updateType === "Create new lead") &&
    extracted.contactName &&
    extracted.contactName !== "Not specified"
  ) {
    const newContact = await prisma.crmContact.create({
      data: {
        organizationId,
        accountId,
        ownerEmployeeId: resolvedOwnerId,
        name: extracted.contactName,
        email:
          extracted.contactEmail ||
          `${extracted.contactName.toLowerCase().replace(/\s+/g, ".")}@example.com`,
        phone: extracted.contactPhone || "",
        leadSource: extracted.leadSource || "Inbound",
        status: "ACTIVE",
      },
    });
    contactId = newContact.id;
  }

  if (dealId) {
    const nextStatus = finalStage === "Won" ? "WON" : finalStage === "Lost" ? "LOST" : "OPEN";

    const updatedDeal = await prisma.crmDeal.update({
      where: { id: dealId },
      data: {
        stage: finalStage,
        dealValue: finalValue > 0 ? finalValue : context.deal!.dealValue,
        expectedCloseDate: finalCloseDate,
        ownerEmployeeId: resolvedOwnerId,
        nextAction: finalNextAction,
        notes: finalNotes,
        lossReason: finalLossReason,
        status: nextStatus,
      },
      include: { account: true, ownerEmployee: true },
    });

    return {
      appliedSummary: `Updated ${updatedDeal.dealCode} (${updatedDeal.account.name}): stage=${updatedDeal.stage}, value=₹${updatedDeal.dealValue.toLocaleString(
        "en-IN"
      )}, nextAction="${updatedDeal.nextAction || "Updated"}"`,
      accountId: updatedDeal.accountId,
      contactId,
      dealId: updatedDeal.id,
      afterSnapshot: {
        dealCode: updatedDeal.dealCode,
        dealName: updatedDeal.dealName,
        accountName: updatedDeal.account.name,
        stage: updatedDeal.stage,
        dealValue: updatedDeal.dealValue,
        expectedCloseDate: updatedDeal.expectedCloseDate,
        owner: updatedDeal.ownerEmployee?.name ?? "Unassigned",
        nextAction: updatedDeal.nextAction,
        status: updatedDeal.status,
      },
    };
  }

  if (
    accountId &&
    (extracted.updateType === "Create new deal" || extracted.updateType === "Create new lead")
  ) {
    const createdDeal = await prisma.crmDeal.create({
      data: {
        organizationId,
        accountId,
        primaryContactId: contactId,
        ownerEmployeeId: resolvedOwnerId,
        dealCode: extracted.dealCode || `DEAL-${Math.floor(3000 + Math.random() * 6999)}`,
        dealName:
          extracted.dealName !== "Unlinked Deal"
            ? extracted.dealName
            : `${extracted.accountName} Opportunity`,
        productService: extracted.productOrService || "ProofRun Enterprise",
        dealValue: finalValue > 0 ? finalValue : 250000,
        stage: finalStage || "Qualified",
        expectedCloseDate: finalCloseDate,
        nextAction: finalNextAction,
        notes: finalNotes,
        status: "OPEN",
      },
      include: { account: true },
    });
    dealId = createdDeal.id;
    return {
      appliedSummary: `Created CRM deal ${createdDeal.dealCode} for ${createdDeal.account.name} (₹${createdDeal.dealValue.toLocaleString("en-IN")})`,
      accountId,
      contactId,
      dealId,
      afterSnapshot: {
        dealCode: createdDeal.dealCode,
        dealName: createdDeal.dealName,
        stage: createdDeal.stage,
        dealValue: createdDeal.dealValue,
        expectedCloseDate: createdDeal.expectedCloseDate,
      },
    };
  }

  return {
    appliedSummary: `Applied CRM update (${extracted.updateType}) for ${extracted.accountName}.`,
    accountId,
    contactId,
    dealId,
    afterSnapshot: {
      accountName: extracted.accountName,
      contactName: extracted.contactName,
      updateType: extracted.updateType,
    },
  };
}
