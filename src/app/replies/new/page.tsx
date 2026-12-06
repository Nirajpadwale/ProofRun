"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/layout/ToastProvider";
import { ReplyPipelineStepper } from "@/components/replies/ReplyPipelineStepper";
import { ReplySubNav } from "@/components/replies/ReplySubNav";
import {
  CheckCircleOutlineIcon,
  MessageBubbleIcon,
  ShieldWarningIcon,
  UploadArrowIcon,
} from "@/components/ui/Icons";
import { DEMO_REPLY_PRESETS, type DemoReplyPreset } from "@/lib/demo-reply-presets";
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

  const loadPresetIntoForm = (preset: DemoReplyPreset) => {
    setChannel(preset.channel);
    setTicketReference(preset.ticketReference);
    setCustomerEmail(preset.customerEmail);
    setOrderNumber(preset.orderId);
    setMessageText(preset.customerMessage);
    setSimulatedDraft(preset.simulatedDraft || "");
    setShowSimulatedDraft(Boolean(preset.simulatedDraft));
    setCustomerName("");
    addToast({
      title: `Loaded ${preset.title}`,
      description: "Ready to run ProofRun Reply Guard verification.",
      variant: "info",
    });
  };

  const runVerification = async (payload: { demoId?: string }) => {
    setIsRunning(true);
    setCompleted(false);
    setActiveStep(0);

    const stepTimers: Array<ReturnType<typeof setTimeout>> = [];
    for (let i = 1; i <= 5; i += 1) {
      stepTimers.push(setTimeout(() => setActiveStep(i), i * 320));
    }

    try {
      let res: Response;
      if (attachmentFile && !payload.demoId) {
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
          body: JSON.stringify(
            payload.demoId
              ? { demoId: payload.demoId }
              : {
                  channel,
                  ticketReference,
                  customerName,
                  customerEmail,
                  orderNumber,
                  messageText,
                  simulatedDraft: simulatedDraft.trim() || undefined,
                }
          ),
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
        description: "Paste or type a customer message or pick a demo preset.",
        variant: "warning",
      });
      return;
    }
    await runVerification({});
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

        {/* Right: One-Click Demo Cases */}
        <aside className="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs lg:col-span-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              One-Click Customer Reply Guard Demos
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Run any realistic scenario immediately or load it into the form to inspect first.
            </p>
          </div>

          <div className="space-y-2.5">
            {DEMO_REPLY_PRESETS.map((preset) => {
              const badgeClass =
                preset.expectedOutcome === "SENT"
                  ? "border-green-200 bg-green-50 text-[#15803D]"
                  : preset.expectedOutcome === "BLOCKED"
                  ? "border-red-200 bg-red-50 text-[#B91C1C]"
                  : "border-amber-200 bg-amber-50 text-[#B45309]";

              return (
                <div
                  key={preset.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 transition-colors hover:border-blue-200 hover:bg-blue-50/20"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-slate-900">{preset.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-600">{preset.subtitle}</p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badgeClass}`}
                    >
                      {preset.expectedOutcome === "SENT" ? (
                        <CheckCircleOutlineIcon className="h-3 w-3" />
                      ) : (
                        <ShieldWarningIcon className="h-3 w-3" />
                      )}
                      {preset.badge}
                    </span>
                  </div>

                  <p className="mt-2 line-clamp-2 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 text-[11px] text-slate-700">
                    “{preset.customerMessage}”
                  </p>

                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={() => runVerification({ demoId: preset.id })}
                      className="inline-flex h-8 flex-1 items-center justify-center rounded-lg bg-[#2563EB] px-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                    >
                      Run Verification
                    </button>
                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={() => loadPresetIntoForm(preset)}
                      className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Load into Form
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
