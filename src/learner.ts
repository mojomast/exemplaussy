import type { LearnerMetrics, StageClassification } from './types';

export const DEFAULT_METRICS: LearnerMetrics = {
  successRate: 0.45,
  hintDemand: 0.55,
  searchErrorRate: 0.35,
  setupErrorRate: 0.25,
  transferErrorRate: 0.35,
  computationErrorRate: 0.15,
  confidence: 0.45,
  independentSuccessRate: 0.25,
  selfExplanationScore: 0.35,
  consecutiveIndependentSuccesses: 0,
  guidanceVisibleSuccessRate: 0.6,
  recentBlankProblemFailures: 2,
  recentWorkedExamplesBeforeFailures: 1
};

export function clamp01(value: number): number {
  if (Number.isNaN(value) || !Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function normalizeMetrics(input: Partial<LearnerMetrics>): LearnerMetrics {
  const merged = { ...DEFAULT_METRICS, ...input };
  return {
    successRate: clamp01(merged.successRate),
    hintDemand: clamp01(merged.hintDemand),
    searchErrorRate: clamp01(merged.searchErrorRate),
    setupErrorRate: clamp01(merged.setupErrorRate),
    transferErrorRate: clamp01(merged.transferErrorRate),
    computationErrorRate: clamp01(merged.computationErrorRate),
    confidence: clamp01(merged.confidence),
    independentSuccessRate: clamp01(merged.independentSuccessRate),
    selfExplanationScore: clamp01(merged.selfExplanationScore),
    guidanceVisibleSuccessRate: clamp01(merged.guidanceVisibleSuccessRate),
    consecutiveIndependentSuccesses: Math.max(0, Math.floor(merged.consecutiveIndependentSuccesses || 0)),
    recentBlankProblemFailures: Math.max(0, Math.floor(merged.recentBlankProblemFailures || 0)),
    recentWorkedExamplesBeforeFailures: Math.max(0, Math.floor(merged.recentWorkedExamplesBeforeFailures || 0))
  };
}

export function classifyLearner(raw: Partial<LearnerMetrics>): StageClassification {
  const m = normalizeMetrics(raw);
  const searchAndSetup = (m.searchErrorRate + m.setupErrorRate) / 2;
  const executionPenalty = m.computationErrorRate * 0.15;
  const readiness =
    m.successRate * 0.28 +
    m.independentSuccessRate * 0.28 +
    (1 - m.hintDemand) * 0.16 +
    (1 - searchAndSetup) * 0.13 +
    m.selfExplanationScore * 0.1 +
    m.confidence * 0.05 -
    executionPenalty;
  const score = clamp01(readiness);
  const rationale: string[] = [];

  if (m.successRate < 0.5) rationale.push('Overall success is still below stable practice range.');
  if (m.hintDemand > 0.55) rationale.push('Hint demand is high, so blank-problem search is likely overloading working memory.');
  if (searchAndSetup > 0.35) rationale.push('Method/setup errors point to schema-selection difficulty, not just arithmetic slips.');
  if (m.selfExplanationScore >= 0.7) rationale.push('Self-explanations are becoming complete enough to support fading.');
  if (m.independentSuccessRate >= 0.75) rationale.push('Independent success is strong, so guidance can be reduced.');
  if (m.consecutiveIndependentSuccesses >= 3) rationale.push('Consecutive independent successes indicate readiness for transfer probes.');

  if (score < 0.4) return { stage: 'novice', score, rationale };
  if (score < 0.65) return { stage: 'transition', score, rationale };
  if (score < 0.82 || m.transferErrorRate > 0.35) return { stage: 'independent', score, rationale };
  return { stage: 'transfer-ready', score, rationale };
}
