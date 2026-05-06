import { describe, expect, it } from 'vitest';
import { classifyLearner, clamp01, normalizeMetrics } from '../src/learner';
import { defaultDeck, generateWarnings, normalizeDeck, prescribeFading } from '../src/fading';
import { exportPlanJSON, exportPlanMarkdown, generateSessionPlan, itemCounts } from '../src/session';

const novice = {
  successRate: 0.2,
  hintDemand: 0.9,
  searchErrorRate: 0.75,
  setupErrorRate: 0.65,
  confidence: 0.25,
  independentSuccessRate: 0.05,
  selfExplanationScore: 0.2,
  recentBlankProblemFailures: 3
};

const transition = {
  successRate: 0.58,
  hintDemand: 0.45,
  searchErrorRate: 0.28,
  setupErrorRate: 0.3,
  confidence: 0.55,
  independentSuccessRate: 0.45,
  selfExplanationScore: 0.5,
  recentWorkedExamplesBeforeFailures: 2
};

const independent = {
  successRate: 0.78,
  hintDemand: 0.2,
  searchErrorRate: 0.12,
  setupErrorRate: 0.12,
  confidence: 0.72,
  independentSuccessRate: 0.78,
  selfExplanationScore: 0.72,
  transferErrorRate: 0.45,
  consecutiveIndependentSuccesses: 2
};

const transferReady = {
  successRate: 0.94,
  hintDemand: 0.04,
  searchErrorRate: 0.02,
  setupErrorRate: 0.03,
  confidence: 0.9,
  independentSuccessRate: 0.92,
  selfExplanationScore: 0.88,
  transferErrorRate: 0.1,
  consecutiveIndependentSuccesses: 5,
  guidanceVisibleSuccessRate: 0.94
};

describe('learner classification', () => {
  it('clamps invalid rates into safe bounds', () => {
    expect(clamp01(2)).toBe(1);
    expect(clamp01(-1)).toBe(0);
    expect(clamp01(Number.NaN)).toBe(0);
  });

  it('normalizes counts to non-negative integers', () => {
    const m = normalizeMetrics({ consecutiveIndependentSuccesses: 2.9, recentBlankProblemFailures: -4 });
    expect(m.consecutiveIndependentSuccesses).toBe(2);
    expect(m.recentBlankProblemFailures).toBe(0);
  });

  it('classifies high-error high-hint learners as novice', () => {
    expect(classifyLearner(novice).stage).toBe('novice');
  });

  it('classifies moderate success learners as transition', () => {
    expect(classifyLearner(transition).stage).toBe('transition');
  });

  it('classifies high independent success with transfer errors as independent', () => {
    expect(classifyLearner(independent).stage).toBe('independent');
  });

  it('classifies fluent low-error learners as transfer-ready', () => {
    expect(classifyLearner(transferReady).stage).toBe('transfer-ready');
  });
});

describe('fading prescription and warnings', () => {
  it('prescribes full worked examples for novices', () => {
    const c = classifyLearner(novice);
    const p = prescribeFading(c, novice, defaultDeck());
    expect(p.guidanceLevel).toBe('worked-example');
    expect(p.revealedSteps).toBe(defaultDeck().totalSteps);
    expect(p.maskedSteps).toBe(0);
  });

  it('prescribes completion problems with some masked steps for transition learners', () => {
    const c = classifyLearner(transition);
    const p = prescribeFading(c, transition, defaultDeck());
    expect(p.guidanceLevel).toBe('completion-problem');
    expect(p.revealedSteps).toBeGreaterThan(0);
    expect(p.maskedSteps).toBeGreaterThan(0);
  });

  it('restores guidance when search and setup errors are overwhelming', () => {
    const c = classifyLearner({ ...independent, searchErrorRate: 0.7, setupErrorRate: 0.6 });
    const p = prescribeFading(c, { ...independent, searchErrorRate: 0.7, setupErrorRate: 0.6 }, defaultDeck());
    expect(p.guidanceLevel).toBe('worked-example');
    expect(p.rationale.join(' ')).toContain('Restore guidance');
  });

  it('fades faster when examples appear redundant', () => {
    const c = classifyLearner(transferReady);
    const p = prescribeFading(c, transferReady, defaultDeck());
    expect(p.revealedSteps).toBeLessThanOrEqual(2);
    expect(p.rationale.join(' ')).toContain('Fade faster');
  });

  it('warns for under-guidance after repeated blank failures', () => {
    expect(generateWarnings(novice).some((w) => w.kind === 'under-guidance')).toBe(true);
  });

  it('warns for expertise reversal with fluent guided success', () => {
    expect(generateWarnings(transferReady).some((w) => w.kind === 'expertise-reversal')).toBe(true);
  });

  it('warns for illusion of understanding when confidence exceeds success', () => {
    expect(generateWarnings({ confidence: 0.9, successRate: 0.35 }).some((w) => w.kind === 'illusion-of-understanding')).toBe(true);
  });

  it('warns for transfer fragility instead of simply adding identical examples', () => {
    const warnings = generateWarnings({ transferErrorRate: 0.8, independentSuccessRate: 0.8 });
    expect(warnings.find((w) => w.kind === 'transfer-fragility')?.action).toContain('comparison');
  });
});

describe('session generation and export', () => {
  it('normalizes deck step labels and bounds total steps', () => {
    const deck = normalizeDeck({ totalSteps: 20, stepLabels: ['A'] });
    expect(deck.totalSteps).toBe(12);
    expect(deck.stepLabels).toHaveLength(12);
  });

  it('generates more guided items for novice sessions', () => {
    const plan = generateSessionPlan(defaultDeck(), novice);
    const guided = plan.items.filter((i) => i.type === 'worked-example' || i.type === 'completion-problem');
    expect(guided.length).toBeGreaterThan(plan.items.filter((i) => i.type === 'independent').length);
  });

  it('generates far transfer probes for transfer-ready sessions', () => {
    const plan = generateSessionPlan(defaultDeck(), transferReady);
    expect(plan.items.filter((i) => i.type === 'far-transfer').length).toBeGreaterThan(0);
  });

  it('scales item counts for long sessions', () => {
    expect(itemCounts('independent', 60).independent).toBeGreaterThan(itemCounts('independent', 30).independent);
  });

  it('creates a parent-teacher card with stage and primary guidance', () => {
    const plan = generateSessionPlan(defaultDeck(), transition);
    expect(plan.parentTeacherCard).toContain('Stage: transition');
    expect(plan.parentTeacherCard).toContain('Primary guidance');
  });

  it('exports valid JSON', () => {
    const plan = generateSessionPlan(defaultDeck(), transition);
    const parsed = JSON.parse(exportPlanJSON(plan));
    expect(parsed.deck.subject).toBe(defaultDeck().subject);
  });

  it('exports Markdown with warnings and sequence headings', () => {
    const plan = generateSessionPlan(defaultDeck(), novice);
    const md = exportPlanMarkdown(plan);
    expect(md).toContain('# Exempla Session Plan');
    expect(md).toContain('## Practice Sequence');
  });

  it('does not behave like a generic flashcard scheduler', () => {
    const plan = generateSessionPlan(defaultDeck(), transition);
    const md = exportPlanMarkdown(plan).toLowerCase();
    expect(md).toContain('completion-problem');
    expect(md).not.toContain('spaced repetition interval');
  });

  it('does not claim to be a black-box AI tutor or solver', () => {
    const plan = generateSessionPlan(defaultDeck(), novice);
    expect(plan.parentTeacherCard.toLowerCase()).not.toContain('ai tutor');
    expect(exportPlanMarkdown(plan).toLowerCase()).not.toContain('authoritative solution');
  });
});
