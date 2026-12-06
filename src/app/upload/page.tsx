"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { RiskBadge, StatusBadge, ValidationBadge } from "@/components/ui/Badge";
import { PipelineStepper } from "@/components/upload/PipelineStepper";
import { useToast } from "@/components/layout/ToastProvider";
import {
  AlertTriangleOutlineIcon,
  ArrowRightThinIcon,
  BanShieldIcon,
  CheckCircleOutlineIcon,
  DocLedgerIcon,
  UploadArrowIcon,
  VerifyPulseIcon,
} from "@/components/ui/Icons";
import { formatINR } from "@/lib/types";

interface UploadPipelineResponse {
  invoice: {
    id: string;
    invoiceNumber: string;
    vendorNameRaw: string;
    totalAmount: number;
    currency: string;
    poNumberRaw: string;
    status: string;
    riskScore: number;
    riskLevel: string;
    aiExplanation: string;
  };
  extracted: {
    vendorName: string;
    vendorGstNumber: string;
    invoiceNumber: string;
    invoiceDate: string;
    dueDate: string;
    totalAmount: number;
    currency: string;
    poNumber: string;
    bankAccountNumber: string;
  };
  validationResults: Array<{
    ruleCode: string;
    ruleName: string;
    claimName: string;
    extractedValue: string;
    status: string;
    severity: string;
    evidenceSource: string;
    explanation: string;
  }>;
  risk: {
    score: number;
    level: string;
    routingDecision: string;
  };
  extractorMode: string;
}

const DEMO_CARDS = [
  {
    id: "safe" as const,
    fileName: "INV-3001-safe.pdf",
    badge: "Safe Invoice",
    badgeClass: "bg-green-50 text-[#15803D] border-green-200",
    title: "INV-3001 · Sharma Enterprises",
    details: "₹43,300 · PO-8891 (₹43,300) · Verified Bank",
    expected: "Expected outcome: Auto-approved",
    icon: CheckCircleOutlineIcon,
    iconColor: "text-[#16A34A]",
  },
  {
    id: "incorrect" as const,
    fileName: "INV-3002-incorrect.pdf",
    badge: "Over-PO Variance",
    badgeClass: "bg-amber-50 text-[#B45309] border-amber-200",
    title: "INV-3002 · Sharma Enterprises",
    details: "₹48,300 · Exceeds PO-8891 by ₹5,000",
    expected: "Expected outcome: Needs human review",
    icon: AlertTriangleOutlineIcon,
    iconColor: "text-[#F59E0B]",
  },
  {
    id: "fraudulent" as const,
    fileName: "INV-2041-fraudulent.pdf",
    badge: "Fraud Risk",
    badgeClass: "bg-red-50 text-[#B91C1C] border-red-200",
    title: "INV-2041 · Sharma Enterprises",
    details: "Duplicate INV-2041 + Changed Bank Account",
    expected: "Expected outcome: Blocked",
    icon: BanShieldIcon,
    iconColor: "text-[#DC2626]",
  },
];

export default function UploadPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [processing, setProcessing] = useState(false);
  const [activeStep, setActiveStep] = useState(-1);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [result, setResult] = useState<UploadPipelineResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const runPipeline = async (payload: { file?: File; demoId?: string }) => {
    setProcessing(true);
    setErrorMsg(null);
    setResult(null);
    setActiveStep(0);
    setUploadProgress(15);

    const stepTimers: ReturnType<typeof setTimeout>[] = [];
    stepTimers.push(setTimeout(() => { setActiveStep(1); setUploadProgress(40); }, 350));
    stepTimers.push(setTimeout(() => { setActiveStep(2); setUploadProgress(65); }, 750));
    stepTimers.push(setTimeout(() => { setActiveStep(3); setUploadProgress(85); }, 1150));

    try {
      const formData = new FormData();
      if (payload.file) {
        formData.append("file", payload.file);
      } else if (payload.demoId) {
        formData.append("demoId", payload.demoId);
      }

      const res = await fetch("/api/invoices/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      stepTimers.forEach(clearTimeout);

      if (!res.ok) {
        throw new Error(data?.error || "Failed to process invoice.");
      }

      setActiveStep(4);
      setUploadProgress(100);
      setResult(data);

      addToast({
        title: `Processed ${data.invoice.invoiceNumber}`,
        description: `Decision: ${data.invoice.status.replace(/_/g, " ")} (Risk ${data.risk.score}/100)`,
        variant:
          data.invoice.status === "AUTO_APPROVED"
            ? "success"
            : data.invoice.status === "BLOCKED"
            ? "error"
            : "warning",
      });

      setTimeout(() => {
        router.push(`/invoices/${data.invoice.id}`);
      }, 1800);
    } catch (err) {
      stepTimers.forEach(clearTimeout);
      const message = err instanceof Error ? err.message : "Upload failed.";
      setErrorMsg(message);
      setActiveStep(-1);
      setUploadProgress(0);
      addToast({
        title: "Upload failed",
        description: message,
        variant: "error",
      });
    } finally {
      setProcessing(false);
    }
  };

  const handleFileSelected = (file: File | undefined) => {
    if (!file) return;
    setSelectedFile(file);
    runPipeline({ file });
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    handleFileSelected(file);
  };

  return (
    <div className="animate-fade-slide space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Upload & Verify Invoice
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Upload a PDF or image invoice to run AI extraction, claim generation,
          deterministic policy checks, and risk routing.
        </p>
      </div>

      {/* Pipeline Stepper */}
      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-bold tracking-wider text-slate-500 uppercase">
            Verification Pipeline
          </span>
          {(processing || result) && (
            <span className="text-xs font-semibold tabular-nums text-[#2563EB]">
              {uploadProgress}% complete
            </span>
          )}
        </div>
        <PipelineStepper activeIndex={activeStep} completed={Boolean(result)} />
        {(processing || result) && (
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-[#2563EB] transition-all duration-300"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Dropzone */}
        <Card className="flex flex-col p-6 lg:col-span-7">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`flex flex-1 flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-14 text-center transition-all ${
              dragActive
                ? "border-[#2563EB] bg-blue-50/70"
                : "border-slate-300 bg-slate-50/40 hover:border-blue-400 hover:bg-blue-50/20"
            }`}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-[#2563EB]">
              <UploadArrowIcon className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-bold text-slate-900">
              Drag and drop your invoice PDF or image
            </h2>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
              Supports PDF, PNG, JPG, or WEBP up to 10 MB. Runs with OpenAI/Gemini when configured or automatically via built-in extraction.
            </p>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,image/png,image/jpeg,image/webp"
              onChange={(e) => handleFileSelected(e.target.files?.[0])}
              className="sr-only"
              id="invoice-file-input"
            />
            <button
              type="button"
              disabled={processing}
              onClick={() => fileInputRef.current?.click()}
              className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-[#2563EB] px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:opacity-60"
            >
              <DocLedgerIcon className="h-4 w-4" />
              <span>{processing ? "Processing Invoice..." : "Select Invoice File"}</span>
            </button>

            {selectedFile && (
              <p className="mt-3 text-xs font-medium tabular-nums text-slate-600">
                Selected: {selectedFile.name} ({Math.max(1, Math.round(selectedFile.size / 1024))} KB)
              </p>
            )}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-[#B91C1C]"
            >
              {errorMsg}
            </div>
          )}
        </Card>

        {/* Seeded Demo Invoices */}
        <Card className="p-6 lg:col-span-5">
          <div className="flex items-center gap-2">
            <VerifyPulseIcon className="h-4 w-4 text-[#2563EB]" />
            <h2 className="text-base font-bold text-slate-900">
              Seeded Live Demo Invoices
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Run any seeded scenario immediately or download its PDF to upload manually.
          </p>

          <div className="mt-4 space-y-3">
            {DEMO_CARDS.map((demo) => {
              const Icon = demo.icon;
              return (
                <div
                  key={demo.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 transition-all hover:border-blue-200 hover:shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${demo.iconColor}`} />
                      <div>
                        <p className="text-sm font-bold text-slate-900">{demo.title}</p>
                        <p className="mt-0.5 text-xs text-slate-600">{demo.details}</p>
                        <p className="mt-1 text-[11px] font-semibold text-slate-500">
                          {demo.expected}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${demo.badgeClass}`}
                    >
                      {demo.badge}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={processing}
                      onClick={() => runPipeline({ demoId: demo.id })}
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white transition-colors hover:bg-[#2563EB] disabled:opacity-50"
                    >
                      <span>Upload & Verify</span>
                      <ArrowRightThinIcon className="h-3.5 w-3.5" />
                    </button>
                    <a
                      href={`/demo-invoices/${demo.fileName}`}
                      download={demo.fileName}
                      className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Download PDF
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Live Extraction & Validation Output */}
      {result && (
        <Card className="animate-fade-slide border-blue-200 p-6">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <CheckCircleOutlineIcon className="h-5 w-5 text-[#16A34A]" />
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Verification Complete · {result.invoice.invoiceNumber}
                </h2>
                <p className="text-xs text-slate-600">
                  Extractor: {result.extractorMode} · Redirecting to detailed verification view...
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={result.invoice.status} />
              <RiskBadge level={result.risk.level} score={result.risk.score} />
              <button
                type="button"
                onClick={() => router.push(`/invoices/${result.invoice.id}`)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <span>Open Detail</span>
                <ArrowRightThinIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div>
              <h3 className="text-xs font-bold tracking-wider text-slate-500 uppercase">
                Extracted Fields
              </h3>
              <dl className="mt-2 grid grid-cols-2 gap-3 rounded-xl border border-slate-200/70 bg-slate-50/70 p-4 text-xs">
                <div>
                  <dt className="text-slate-500">Vendor</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">{result.extracted.vendorName}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Invoice #</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">{result.extracted.invoiceNumber}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Amount</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                    {formatINR(result.extracted.totalAmount, result.extracted.currency)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">PO Number</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-slate-900">{result.extracted.poNumber || "—"}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">GSTIN</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-slate-900">{result.extracted.vendorGstNumber || "—"}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Bank Account</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-slate-900">{result.extracted.bankAccountNumber || "—"}</dd>
                </div>
              </dl>
            </div>

            <div>
              <h3 className="text-xs font-bold tracking-wider text-slate-500 uppercase">
                Validation Summary
              </h3>
              <div className="mt-2 max-h-48 space-y-2 overflow-y-auto pr-1">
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
          </div>
        </Card>
      )}
    </div>
  );
}
