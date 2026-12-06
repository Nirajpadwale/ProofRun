import type {
  CrmAccount,
  CrmContact,
  CrmDeal,
  CrmEmployee,
} from "@prisma/client";
import { prisma } from "@/lib/db";

export type FullCrmContact = CrmContact & {
  account: CrmAccount;
  ownerEmployee: CrmEmployee | null;
};

export type FullCrmDeal = CrmDeal & {
  account: CrmAccount;
  primaryContact: CrmContact | null;
  ownerEmployee: CrmEmployee | null;
};

export interface CrmContextBundle {
  account: CrmAccount | null;
  contact: FullCrmContact | null;
  deal: FullCrmDeal | null;
  proposedOwner: CrmEmployee | null;
  duplicateContacts: FullCrmContact[];
  duplicateDeals: FullCrmDeal[];
  conflictingOwnerDeals: FullCrmDeal[];
  allAccounts: CrmAccount[];
  allContacts: FullCrmContact[];
  allDeals: FullCrmDeal[];
  allEmployees: CrmEmployee[];
}

export function extractIndianRupeeNumbers(text: string): number[] {
  const matches = [...text.matchAll(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)/gi)];
  const vals: number[] = [];
  for (const m of matches) {
    const num = Number.parseFloat((m[1] || "").replace(/,/g, ""));
    if (Number.isFinite(num) && num > 0) vals.push(num);
  }
  return vals;
}

export async function retrieveCrmContext(params: {
  organizationId: string;
  rawInputText: string;
  accountHint?: string;
  contactHint?: string;
  dealIdHint?: string;
  ownerHint?: string;
  contactEmailHint?: string;
  dealNameHint?: string;
}): Promise<CrmContextBundle> {
  const [allAccounts, allContacts, allDeals, allEmployees] = await Promise.all([
    prisma.crmAccount.findMany({
      where: { organizationId: params.organizationId },
    }),
    prisma.crmContact.findMany({
      where: { organizationId: params.organizationId },
      include: { account: true, ownerEmployee: true },
    }),
    prisma.crmDeal.findMany({
      where: { organizationId: params.organizationId },
      include: { account: true, primaryContact: true, ownerEmployee: true },
    }),
    prisma.crmEmployee.findMany({
      where: { organizationId: params.organizationId },
    }),
  ]);

  const lowerInput = params.rawInputText.toLowerCase();
  const dealCodeMatch =
    (params.dealIdHint || "").trim().toUpperCase() ||
    (params.rawInputText.match(/\bDEAL-\d+\b/i)?.[0]?.toUpperCase() ?? "");

  // 1. Account resolution
  const accountHintLower = (params.accountHint || "").trim().toLowerCase();
  let account: CrmAccount | null =
    (accountHintLower
      ? allAccounts.find(
          (a) =>
            a.name.toLowerCase() === accountHintLower ||
            a.accountCode.toLowerCase() === accountHintLower ||
            a.name.toLowerCase().includes(accountHintLower)
        )
      : null) ??
    allAccounts.find((a) => lowerInput.includes(a.name.toLowerCase())) ??
    null;

  // 2. Deal resolution (by exact code -> dealNameHint -> account + amount match)
  let deal: FullCrmDeal | null = dealCodeMatch
    ? allDeals.find((d) => d.dealCode.toUpperCase() === dealCodeMatch) ?? null
    : null;

  if (!deal && params.dealNameHint) {
    const targetName = params.dealNameHint.trim().toLowerCase();
    deal =
      allDeals.find(
        (d) =>
          d.dealName.toLowerCase().includes(targetName) ||
          targetName.includes(d.dealName.toLowerCase())
      ) ?? null;
  }

  if (!deal && account) {
    const nums = extractIndianRupeeNumbers(params.rawInputText);
    const accountDeals = allDeals.filter(
      (d) => d.accountId === account!.id && d.status === "OPEN"
    );
    if (nums.length >= 1) {
      const firstAmt = nums[0];
      deal =
        accountDeals.find((d) => Math.abs(d.dealValue - firstAmt) < 1) ?? null;
    }
    if (!deal && accountDeals.length === 1) {
      deal = accountDeals[0];
    }
  }

  if (deal && !account) {
    account = deal.account;
  }

  // 3. Contact resolution
  const contactEmailLower = (params.contactEmailHint || "").trim().toLowerCase();
  const contactHintLower = (params.contactHint || "").trim().toLowerCase();

  let contact: FullCrmContact | null = null;
  if (contactEmailLower) {
    contact =
      allContacts.find(
        (c) => c.status === "ACTIVE" && c.email.toLowerCase() === contactEmailLower
      ) ?? null;
  }
  if (!contact && contactHintLower) {
    contact =
      allContacts.find(
        (c) =>
          c.status === "ACTIVE" &&
          (!account || c.accountId === account.id) &&
          (c.name.toLowerCase() === contactHintLower ||
            c.name.toLowerCase().includes(contactHintLower) ||
            contactHintLower.includes(c.name.toLowerCase()))
      ) ?? null;
  }
  if (!contact) {
    contact =
      allContacts.find((c) => {
        if (c.status !== "ACTIVE") return false;
        if (account && c.accountId !== account.id) return false;
        const firstName = c.name.split(" ")[0].toLowerCase();
        return (
          lowerInput.includes(c.name.toLowerCase()) ||
          (firstName.length >= 4 && lowerInput.includes(firstName))
        );
      }) ?? null;
  }
  if (!contact && deal?.primaryContactId) {
    contact =
      allContacts.find((c) => c.id === deal!.primaryContactId) ?? null;
  }

  // 4. Duplicate candidate detection
  const duplicateContacts = allContacts.filter((c) => {
    if (c.status !== "ACTIVE") return false;
    if (contact && c.id === contact.id) return true;
    const sameEmail =
      Boolean(contactEmailLower) && c.email.toLowerCase() === contactEmailLower;
    const sameNameAtAccount =
      Boolean(account && contactHintLower) &&
      c.accountId === account!.id &&
      c.name.toLowerCase() === contactHintLower;
    const nameInTextAtAccount =
      Boolean(account) &&
      c.accountId === account!.id &&
      lowerInput.includes(c.name.toLowerCase());
    return sameEmail || sameNameAtAccount || nameInTextAtAccount;
  });

  const duplicateDeals = allDeals.filter((d) => {
    if (d.status !== "OPEN") return false;
    if (deal && d.id === deal.id) return false;
    const sameAccount = Boolean(account) && d.accountId === account!.id;
    const sameName =
      Boolean(params.dealNameHint) &&
      d.dealName.toLowerCase() === params.dealNameHint!.trim().toLowerCase();
    return sameAccount && sameName;
  });

  // 5. Conflicting contact owner across active deals
  const conflictingOwnerDeals = contact
    ? allDeals.filter(
        (d) =>
          d.status === "OPEN" &&
          d.primaryContactId === contact!.id &&
          deal &&
          d.id !== deal.id &&
          d.ownerEmployeeId !== deal.ownerEmployeeId
      )
    : [];

  // 6. Owner employee lookup
  const ownerHintLower = (params.ownerHint || "").trim().toLowerCase();
  let proposedOwner: CrmEmployee | null = null;
  if (ownerHintLower) {
    proposedOwner =
      allEmployees.find(
        (e) =>
          e.name.toLowerCase() === ownerHintLower ||
          e.email.toLowerCase() === ownerHintLower ||
          e.employeeCode.toLowerCase() === ownerHintLower
      ) ?? null;
  } else {
    const mentionedEmp = allEmployees.find((e) =>
      lowerInput.includes(e.name.toLowerCase())
    );
    proposedOwner = mentionedEmp ?? deal?.ownerEmployee ?? null;
  }

  return {
    account,
    contact,
    deal,
    proposedOwner,
    duplicateContacts,
    duplicateDeals,
    conflictingOwnerDeals,
    allAccounts,
    allContacts,
    allDeals,
    allEmployees,
  };
}
