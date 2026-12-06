import fs from "fs";
import path from "path";
export { DEMO_REFUND_PRESETS, type DemoRefundPreset } from "@/lib/demo-refund-presets";

function buildProofSvg(title: string, subtitle: string, orderId: string, accent: string): string {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
  <rect width="640" height="400" fill="#F8FAFC"/>
  <rect x="24" y="24" width="592" height="352" rx="16" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
  <rect x="48" y="48" width="544" height="200" rx="12" fill="#F1F5F9" stroke="#CBD5E1" stroke-dasharray="6 4"/>
  <circle cx="320" cy="138" r="46" fill="${accent}" fill-opacity="0.14" stroke="${accent}" stroke-width="3"/>
  <path d="M300 138L340 138M320 118L320 158" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>
  <text x="320" y="214" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#0F172A">CUSTOMER PROOF ATTACHMENT · ${esc(orderId)}</text>
  <text x="48" y="286" font-family="sans-serif" font-size="18" font-weight="700" fill="#0F172A">${esc(title)}</text>
  <text x="48" y="314" font-family="sans-serif" font-size="13" fill="#475569">${esc(subtitle)}</text>
  <text x="48" y="346" font-family="monospace" font-size="12" fill="#2563EB">Verified Image Metadata · Timestamp 2026-12-06</text>
</svg>`;
}

export function writeDemoRefundProofsToPublic(baseDir: string): string[] {
  const dir = path.join(baseDir, "public", "demo-refunds");
  fs.mkdirSync(dir, { recursive: true });

  const files: Array<{ name: string; content: string }> = [
    {
      name: "proof-earbuds-damage.svg",
      content: buildProofSvg(
        "Wireless Earbuds — Cracked Hinge Photo",
        "Customer uploaded unboxing evidence showing lid hinge fracture on arrival.",
        "ORD-1001",
        "#F59E0B"
      ),
    },
    {
      name: "proof-smartwatch-issue.svg",
      content: buildProofSvg(
        "Smartwatch — Sensor Fault & Loose Clasp",
        "Customer photo showing disconnected optical sensor readout and strap latch defect.",
        "ORD-1002",
        "#2563EB"
      ),
    },
  ];

  const written: string[] = [];
  for (const file of files) {
    const outPath = path.join(dir, file.name);
    fs.writeFileSync(outPath, file.content, "utf8");
    written.push(outPath);
  }
  return written;
}
