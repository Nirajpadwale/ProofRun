"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/layout/ToastProvider";
import { ReplyPipelineStepper } from "@/components/replies/ReplyPipelineStepper";
import { ReplySubNav } from "@/components/replies/ReplySubNav";
import {
  CheckCircleOutlineIcon,
  MessageBubbleIcon,
  UploadArrowIcon,
} from "@/components/ui/Icons";
import { REPLY_CHANNELS } from "@/lib/types";

export default function NewCustomerReplyPage() {
  const router = useRouter();
  const { addToast } = useToast();

  const [channel, setChannel] = useState<string>("EMAIL");
  const [ticketReference, setTicketReference] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [messageText, setMessageText] = useState("");
  const [simulatedDraft, setSimulatedDraft] = useState("");
  const [showSimulatedDraft, setShowSimulatedDraft] = useState(false);
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);

  const [isRunning, setIsRunning] = useState(false);
  const [activeStep, setActiveStep] = useState(-1);
  const [completed, setCompleted] = useState(false);

  const runVerification = async () => {
    setIsRunning(true);
    setCompleted(false);
    setActiveStep(0);

    const stepTimers: Array<ReturnType<typeof setTimeout>> = [];
    for (let i = 1; i <= 5; i += 1) {
      stepTimers.push(setTimeout(() => setActiveStep(i), i * 320));
    }

    try {
      let res: Response;
      if (attachmentFile) {
        const fd = new FormData();
        fd.append("channel", channel);
        fd.append("ticketReference", ticketReference);
        fd.append("customerName", customerName);
        fd.append("customerEmail", customerEmail);
        fd.append("orderNumber", orderNumber);
        fd.append("messageText", messageText);
        if (simulatedDraft.trim()) {
          fd.append("simulatedDraft", simulatedDraft.trim());
        }
        fd.append("attachment", attachmentFile);
        res = await fetch("/api/replies", { method: "POST", body: fd });
      } else {
        res = await fetch("/api/replies", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            channel,
            ticketReference,
            customerName,
            customerEmail,
            orderNumber,
            messageText,
            simulatedDraft: simulatedDraft.trim() || undefined,
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to verify customer reply.");
      }

      setActiveStep(6);
      setCompleted(true);
      addToast({
        title: `Reply routed: ${data.reply.status.replace(/_/g, " ")}`,
        description: `Risk score ${data.reply.riskScore}/100 (${data.reply.riskLevel})`,
        variant:
          data.reply.status === "SENT"
            ? "success"
            : data.reply.status === "BLOCKED"
            ? "error"
            : "warning",
      });
      router.push(`/replies/${data.reply.id}`);
    } catch (err) {
      addToast({
        title: "Verification failed",
        description: err instanceof Error ? err.message : "Unexpected error",
        variant: "error",
      });
      setIsRunning(false);
      setActiveStep(-1);
    } finally {
      stepTimers.forEach(clearTimeout);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageText.trim()) {
      addToast({
        title: "Customer message required",
        description: "Paste or type a customer support message to draft and verify.",
        variant: "warning",
      });
      return;
    }
    await runVerification();
  };

  return (
    <div className="space-y-6">
      <ReplySubNav />

      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
          AI Draft & Verification Intake
        </span>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          New Customer Reply Check
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          Paste a customer message from Email, WhatsApp, Chat, or Support Ticket. AI
          retrieves Order DB, Product Catalog, and Knowledge Base articles to draft a reply,
          then ProofRun verifies 16 claims across 14 guardrails before any reply is sent.
        </p>
      </div>

      {/* Live 7-step pipeline stepper */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
        <ReplyPipelineStepper activeIndex={activeStep} completed={completed} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Message & Context Form */}
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs lg:col-span-7"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <fieldset className="sm:col-span-2">
              <legend className="text-xs font-semibold text-slate-700">
                Channel
              </legend>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {REPLY_CHANNELS.map((ch) => {
                  const label =
                    ch === "SUPPORT_TICKET"
                      ? "Support Ticket"
                      : ch === "WHATSAPP"
                      ? "WhatsApp"
                      : ch === "EMAIL"
                      ? "Email"
                      : "Chat";
                  return (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => setChannel(ch)}
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        channel === ch
                          ? "border-[#2563EB] bg-blue-50 text-[#1D4ED8]"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div>
              <label
                htmlFor="reply-customer-name"
                className="block text-xs font-semibold text-slate-700"
              >
                Customer Name (Optional)
              </label>
              <input
                id="reply-customer-name"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Auto-matched from email/order if blank"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="reply-customer-email"
                className="block text-xs font-semibold text-slate-700"
              >
                Customer Email (Optional)
              </label>
              <input
                id="reply-customer-email"
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="e.g., priya.sharma@example.com"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="reply-order-number"
                className="block text-xs font-semibold text-slate-700"
              >
                Order ID (Optional)
              </label>
              <input
                id="reply-order-number"
                type="text"
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                placeholder="e.g., ORD-2001"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="reply-ticket-ref"
                className="block text-xs font-semibold text-slate-700"
              >
                Ticket Reference (Optional)
              </label>
              <input
                id="reply-ticket-ref"
                type="text"
                value={ticketReference}
                onChange={(e) => setTicketReference(e.target.value)}
                placeholder="e.g., TKT-4101"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="reply-customer-message"
              className="block text-xs font-semibold text-slate-700"
            >
              Customer Message
            </label>
            <textarea
              id="reply-customer-message"
              rows={5}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder="Paste the customer email, WhatsApp chat, or support ticket message..."
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          {/* Optional Attachment */}
          <div>
            <label
              htmlFor="reply-attachment"
              className="block text-xs font-semibold text-slate-700"
            >
              Optional Customer Attachment or Screenshot (PNG, JPG, PDF, TXT)
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-3">
              <UploadArrowIcon className="h-4 w-4 text-slate-500" />
              <input
                id="reply-attachment"
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.pdf,.txt"
                onChange={(e) => setAttachmentFile(e.target.files?.[0] ?? null)}
                className="text-xs text-slate-600 file:mr-3 file:rounded-md file:border file:border-slate-200 file:bg-white file:px-3 file:py-1 file:text-xs file:font-semibold file:text-slate-700"
              />
            </div>
          </div>

          {/* Optional Simulated AI Draft Override (for red-teaming / testing) */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">
                Test Custom AI Draft (Optional)
              </span>
              <button
                type="button"
                onClick={() => setShowSimulatedDraft((v) => !v)}
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                {showSimulatedDraft ? "Hide" : "Simulate risky AI draft"}
              </button>
            </div>
            {showSimulatedDraft && (
              <textarea
                rows={3}
                value={simulatedDraft}
                onChange={(e) => setSimulatedDraft(e.target.value)}
                placeholder="Optional: paste a risky AI draft reply to watch ProofRun catch policy violations..."
                className="mt-2 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
              />
            )}
          </div>

          <button
            type="submit"
            disabled={isRunning}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <MessageBubbleIcon className="h-4 w-4" />
            {isRunning
              ? "Drafting & Running ProofRun Guardrails..."
              : "Draft & Verify Customer Reply"}
          </button>
        </form>

        {/* Right: Reply Safety Guardrails */}
        <aside className="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs lg:col-span-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Customer Reply Guardrails
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              ProofRun verifies every AI customer response before it reaches your customer.
            </p>
          </div>

          <div className="space-y-2.5">
            {[
              {
                title: "Knowledge Base & Catalog Grounding",
                desc: "Verifies product specifications, pricing, and policies against your official records.",
              },
              {
                title: "Unapproved Promise Prevention",
                desc: "Blocks unauthorized refunds, discounts, replacements, or unconfirmed delivery dates.",
              },
              {
                title: "PII & Confidentiality Protection",
                desc: "Screens outbound messages for leaked personal data, secrets, or internal notes.",
              },
              {
                title: "Safer Rewrite Generation",
                desc: "Suggests compliant alternative wording when risky claims are detected.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-xl border border-slate-200/90 bg-[#FAFBFF] p-3.5"
              >
                <div className="flex items-center gap-2">
                  <CheckCircleOutlineIcon className="h-4 w-4 shrink-0 text-[#16A34A]" />
                  <p className="text-xs font-bold text-slate-900">{item.title}</p>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{item.desc}</p>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
