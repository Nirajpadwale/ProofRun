import { RiskLevel } from "@/lib/types";

/**
 * Clamps a raw risk point sum cleanly to the canonical 0..100 scale.
 */
export function clampRiskScore(rawScore: number): number {
  if (!Number.isFinite(rawScore)) return 0;
  return Math.min(100, Math.max(0, Math.round(rawScore)));
}

/**
 * Maps a 0..100 risk score to a RiskLevel bucket using module-appropriate thresholds.
 */
export function deriveRiskLevel(
  score: number,
  thresholds: { critical: number; high: number; medium: number } = {
    critical: 86,
    high: 61,
    medium: 31,
  }
): RiskLevel {
  if (score >= thresholds.critical) return "CRITICAL";
  if (score >= thresholds.high) return "HIGH";
  if (score >= thresholds.medium) return "MEDIUM";
  return "LOW";
}
