"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { RiskBadge, StatusBadge, ValidationBadge } from "@/components/ui/Badge";
import { RefundSubNav } from "@/components/refunds/RefundSubNav";
import { RefundPipelineStepper } from "@/components/refunds/RefundPipelineStepper";
import { useToast } from "@/components/layout/ToastProvider";
import { DEMO_REFUND_PRESETS } from "@/lib/demo-refund-presets";
import {
  ArrowRightThinIcon,
  CheckCircleOutlineIcon,
  MessageBubbleIcon,
  UploadArrowIcon,
  VerifyPulseIcon,
} from "@/components/ui/Icons";
import { formatINR } from "@/lib/types";

interface OrderOption {
  id: string;
  orderNumber: string;
  productName: string;
  productCategory: string;
  orderAmount: number;
  currency: string;
  deliveryDate: string;
  customerName: string;
  customerEmail: string;
}

interface RefundPipelineResponse {
  refundRequest: {
    id: string;
    orderNumberRaw: string;
    customerNameRaw: string;
    requestedAmount: number;
    currency: string;
    status: string;
    riskScore: number;
    riskLevel: string;
  };
  extracted: {
    customerName: string;
    customerEmail: string;
    orderId: string;
    productName: string;
    productCategory: string;
    refundReason: string;
    requestedAmount: number;
    currency: string;
    refundMethod: string;
  };
  validationResults: Array<{
    ruleCode: string;
    ruleName: string;
    status: string;
  }>;
  risk: {
    score: number;
    level: string;
  };
  extractorMode: string;
}

const BADGE_CLASSES: Record<string, string> = {
  AUTO_APPROVED: "bg-green-50 text-[#15803D] border-green-200",
  NEEDS_REVIEW: "bg-amber-50 text-[#B45309] border-amber-200",
  BLOCKED: "bg-red-50 text-[#B91C1C] border-red-200",
};

function detectCategoryClient(text: string, fileName = ""): string {
  const lower = `${text} ${fileName}`.toLowerCase();
  if (/(t-shirt|tshirt|shirt|jeans|jacket|hoodie|apparel|dress|kurta|trouser|cloth)/.test(lower)) {
    return "Apparel";
  }
  if (/(shoe|sneaker|boot|sandal|footwear)/.test(lower)) return "Footwear";
  if (/(earbud|headphone|speaker|mic|microphone|audio)/.test(lower)) return "Audio Electronics";
  if (/(smartwatch|watch|wearable)/.test(lower)) return "Wearables";
  if (/(keyboard|mouse|dock|hub|monitor|laptop|charger|adapter)/.test(lower)) {
    return "Peripherals & Electronics";
  }
  if (/(purifier|filter|kettle|grinder|appliance)/.test(lower)) {
    return "Home & Kitchen Appliances";
  }
  if (/(license|software|subscription|digital|key)/.test(lower)) return "Digital Software";
  return text.trim() || fileName ? "General Merchandise" : "Auto-detected on upload/message";
}

export default function NewRefundRequestPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [orders, setOrders] = useState<OrderOption[]>([]);
  const [customerMessage, setCustomerMessage] = useState("");
  const [customerNameOverride, setCustomerNameOverride] = useState("");
  const [customerEmailOverride, setCustomerEmailOverride] = useState("");
  const [orderIdOverride, setOrderIdOverride] = useState("");
  const [requestedAmountOverride, setRequestedAmountOverride] = useState("");
  const [deliveryDateOverride, setDeliveryDateOverride] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [processing, setProcessing] = useState(false);
  const [activeStep, setActiveStep] = useState(-1);
  const [result, setResult] = useState<RefundPipelineResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/refunds/orders", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.orders) setOrders(data.orders);
      })
      .catch(() => {});
  }, []);

  const matchedOrder = useMemo(() => {
    const code = orderIdOverride.trim().toUpperCase();
    if (!code) return null;
    return orders.find((o) => o.orderNumber.toUpperCase() === code) ?? null;
  }, [orderIdOverride, orders]);

  const autoProductCategory = useMemo(() => {
    if (matchedOrder) return `${matchedOrder.productCategory} (from ${matchedOrder.orderNumber})`;
    return detectCategoryClient(customerMessage, proofFile?.name || "");
  }, [matchedOrder, customerMessage, proofFile]);

  const handleOrderChange = (val: string) => {
    setOrderIdOverride(val);
    const found = orders.find((o) => o.orderNumber.toUpperCase() === val.trim().toUpperCase());
    if (found) {
      if (!customerNameOverride) setCustomerNameOverride(found.customerName);
      if (!customerEmailOverride) setCustomerEmailOverride(found.customerEmail);
      if (!deliveryDateOverride) setDeliveryDateOverride(found.deliveryDate);
      if (!requestedAmountOverride) setRequestedAmountOverride(String(found.orderAmount));
    }
  };

  const runAnalysis = async (opts: { demoId?: string }) => {
    setProcessing(true);
    setErrorMsg(null);
    setResult(null);
    setActiveStep(0);

    const timers: ReturnType<typeof setTimeout>[] = [
      setTimeout(() => setActiveStep(1), 280),
      setTimeout(() => setActiveStep(2), 620),
      setTimeout(() => setActiveStep(3), 940),
      setTimeout(() => setActiveStep(4), 1240),
    ];

    try {
      const formData = new FormData();
      if (opts.demoId) {
        formData.append("demoId", opts.demoId);
      } else {
        formData.append("customerMessage", customerMessage);
        if (customerNameOverride.trim()) {
          formData.append("customerNameOverride", customerNameOverride.trim());
        }
        if (customerEmailOverride.trim()) {
          formData.append("customerEmailOverride", customerEmailOverride.trim());
        }
        if (orderIdOverride.trim()) {
          formData.append("orderIdOverride", orderIdOverride.trim());
        }
        if (requestedAmountOverride.trim()) {
          formData.append("requestedAmountOverride", requestedAmountOverride.trim());
        }
        if (deliveryDateOverride.trim()) {
          formData.append("deliveryDateOverride", deliveryDateOverride.trim());
        }
        if (proofFile) {
          formData.append("proofFile", proofFile);
        }
      }

      const res = await fetch("/api/refunds", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      timers.forEach(clearTimeout);

      if (!res.ok) {
        throw new Error(data?.error || "Failed to analyze refund request.");
      }

      setActiveStep(5);
      setResult(data);

      addToast({
        title: `Analyzed ${data.refundRequest.orderNumberRaw}`,
        description: `Decision: ${data.refundRequest.status.replace(/_/g, " ")} (Risk ${data.risk.score}/100)`,
        variant:
          data.refundRequest.status === "AUTO_APPROVED"
            ? "success"
            : data.refundRequest.status === "BLOCKED"
            ? "error"
            : "warning",
      });

      setTimeout(() => {
        router.push(`/refunds/${data.refundRequest.id}`);
      }, 1600);
    } catch (err) {
      timers.forEach(clearTimeout);
      const message = err instanceof Error ? err.message : "Analysis failed.";
      setErrorMsg(message);
      setActiveStep(-1);
      addToast({
        title: "Refund analysis failed",
        description: message,
        variant: "error",
      });
    } finally {
      setProcessing(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runAnalysis({});
  };

  return (
    <div className="animate-fade-slide space-y-6">
      <RefundSubNav />

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          New Refund Request
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Paste a customer support message, optionally enter customer/order details or upload
          proof/receipt documents, and let ProofRun automatically detect product category and validate policy.
        </p>
      </div>

      {/* 6-Stage Pipeline */}
      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-bold tracking-wider text-slate-500 uppercase">
            Refund Verification Pipeline
          </span>
          {(processing || result) && (
            <span className="text-xs font-semibold text-[#2563EB]">
              {result ? "Completed" : "Running checks..."}
            </span>
          )}
        </div>
        <RefundPipelineStepper activeIndex={activeStep} completed={Boolean(result)} />
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Intake Form */}
        <Card className="p-6 lg:col-span-7">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageBubbleIcon className="h-4 w-4 text-[#2563EB]" />
                <h2 className="text-base font-bold text-slate-900">
                  Customer Support Message & Details
                </h2>
              </div>
              <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                Category: {autoProductCategory}
              </span>
            </div>

            <div>
              <label
                htmlFor="refund-message"
                className="block text-xs font-semibold text-slate-700"
              >
                Customer Message <span className="text-[#DC2626]">*</span>
              </label>
              <textarea
                id="refund-message"
                name="customerMessage"
                rows={4}
                required
                value={customerMessage}
                onChange={(e) => setCustomerMessage(e.target.value)}
                placeholder="Paste customer refund email or chat message (e.g. product issue, reason, and details)..."
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="order-id-override"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Order ID (optional)
                </label>
                <input
                  id="order-id-override"
                  name="orderIdOverride"
                  type="text"
                  list="seeded-order-options"
                  value={orderIdOverride}
                  onChange={(e) => handleOrderChange(e.target.value)}
                  placeholder="e.g. ORD-1001"
                  className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:bg-white focus:outline-none"
                />
                <datalist id="seeded-order-options">
                  {orders.map((o) => (
                    <option key={o.id} value={o.orderNumber}>
                      {o.productName} ({o.productCategory}) · {o.customerName}
                    </option>
                  ))}
                </datalist>
              </div>

              <div>
                <label
                  htmlFor="customer-email-override"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Customer Email (optional)
                </label>
                <input
                  id="customer-email-override"
                  name="customerEmailOverride"
                  type="email"
                  value={customerEmailOverride}
                  onChange={(e) => setCustomerEmailOverride(e.target.value)}
                  placeholder="customer@example.com"
                  className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="customer-name-override"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Customer Name (optional)
                </label>
                <input
                  id="customer-name-override"
                  name="customerNameOverride"
                  type="text"
                  value={customerNameOverride}
                  onChange={(e) => setCustomerNameOverride(e.target.value)}
                  placeholder="e.g. Priya Sharma"
                  className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="requested-amount-override"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Refund Amount ₹ (optional)
                </label>
                <input
                  id="requested-amount-override"
                  name="requestedAmountOverride"
                  type="number"
                  min={0}
                  step="any"
                  value={requestedAmountOverride}
                  onChange={(e) => setRequestedAmountOverride(e.target.value)}
                  placeholder="e.g. 800"
                  className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm font-medium tabular-nums text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="delivery-date-override"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Delivery Date (optional)
                </label>
                <input
                  id="delivery-date-override"
                  name="deliveryDateOverride"
                  type="date"
                  value={deliveryDateOverride}
                  onChange={(e) => setDeliveryDateOverride(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm font-medium tabular-nums text-slate-900 focus:border-[#2563EB] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="proof-file-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Proof Image / Order PDF (optional)
                </label>
                <input
                  ref={fileInputRef}
                  id="proof-file-input"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml,.pdf"
                  onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-1.5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <UploadArrowIcon className="h-4 w-4 text-[#2563EB]" />
                  <span className="truncate">
                    {proofFile ? proofFile.name : "Upload Screenshot or PDF"}
                  </span>
                </button>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-[#B91C1C]"
              >
                {errorMsg}
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={processing}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#2563EB] px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:opacity-60"
              >
                <VerifyPulseIcon className="h-4 w-4" />
                <span>{processing ? "Analyzing Refund Request..." : "Analyze Refund Request"}</span>
              </button>
            </div>
          </form>
        </Card>

        {/* 6 Demo Refund Scenarios */}
        <Card className="p-6 lg:col-span-5">
          <div className="flex items-center gap-2">
            <VerifyPulseIcon className="h-4 w-4 text-[#7C3AED]" />
            <h2 className="text-base font-bold text-slate-900">
              Seeded Demo Refund Scenarios (6)
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Load a scenario into the form or run its verification pipeline in one click.
          </p>

          <div className="mt-4 max-h-[470px] space-y-2.5 overflow-y-auto pr-1">
            {DEMO_REFUND_PRESETS.map((preset) => (
              <div
                key={preset.id}
                className="rounded-xl border border-slate-200 bg-white p-3.5 transition-all hover:border-blue-200 hover:shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900">{preset.title}</p>
                    <p className="mt-0.5 text-[11px] text-slate-600">{preset.subtitle}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                      BADGE_CLASSES[preset.expectedOutcome]
                    }`}
                  >
                    {preset.badge}
                  </span>
                </div>

                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => runAnalysis({ demoId: preset.id })}
                    className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-lg bg-slate-900 px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#2563EB] disabled:opacity-50"
                  >
                    <span>Analyze Refund</span>
                    <ArrowRightThinIcon className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => {
                      setCustomerMessage(preset.customerMessage);
                      handleOrderChange(preset.orderIdHint);
                    }}
                    className="inline-flex h-7 items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Fill Form
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Live Result Preview */}
      {result && (
        <Card className="animate-fade-slide border-blue-200 p-6">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <CheckCircleOutlineIcon className="h-5 w-5 text-[#16A34A]" />
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Analysis Complete · {result.refundRequest.orderNumberRaw}
                </h2>
                <p className="text-xs text-slate-600">
                  Extractor: {result.extractorMode} · Redirecting to Refund Verification Detail...
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={result.refundRequest.status} />
              <RiskBadge level={result.risk.level} score={result.risk.score} />
              <button
                type="button"
                onClick={() => router.push(`/refunds/${result.refundRequest.id}`)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <span>Open Detail</span>
                <ArrowRightThinIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200/70 bg-slate-50/70 p-4 text-xs">
              <div>
                <dt className="text-slate-500">Customer</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">{result.extracted.customerName}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Order ID</dt>
                <dd className="mt-0.5 font-mono font-semibold text-slate-900">{result.extracted.orderId || "—"}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Product Category</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">{result.extracted.productCategory}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Refund Amount</dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                  {formatINR(result.extracted.requestedAmount, result.extracted.currency)}
                </dd>
              </div>
            </dl>

            <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
              {result.validationResults.map((v) => (
                <div
                  key={v.ruleCode}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/70 bg-slate-50/70 px-3 py-2 text-xs"
                >
                  <span className="font-medium text-slate-800">{v.ruleName}</span>
                  <ValidationBadge status={v.status} />
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
