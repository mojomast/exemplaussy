import type { FadingPrescription, LearnerMetrics, StageClassification, TopicDeck, Warning } from './types';
import { normalizeMetrics } from './learner';

export function defaultDeck(): TopicDeck {
  return {
    subject: 'Algebra',
    problemFamily: 'Linear equations with variables on both sides',
    sessionMinutes: 30,
    totalSteps: 6,
    stepLabels: ['Represent', 'Choose method', 'Set up', 'Transform', 'Compute', 'Check/explain']
  };
}

export function normalizeDeck(input: Partial<TopicDeck>): TopicDeck {
  const fallback = defaultDeck();
  const totalSteps = Math.max(3, Math.min(12, Math.floor(input.totalSteps ?? fallback.totalSteps)));
  const labels = (input.stepLabels && input.stepLabels.length > 0 ? input.stepLabels : fallback.stepLabels)
    .slice(0, totalSteps)
    .map((label) => label.trim())
    .filter(Boolean);
  while (labels.length < totalSteps) labels.push(`Step ${labels.length + 1}`);
  return {
    subject: (input.subject || fallback.subject).trim() || fallback.subject,
    problemFamily: (input.problemFamily || fallback.problemFamily).trim() || fallback.problemFamily,
    sessionMinutes: Math.max(10, Math.min(120, Math.floor(input.sessionMinutes ?? fallback.sessionMinutes))),
    totalSteps,
    stepLabels: labels
  };
}

export function prescribeFading(
  classification: StageClassification,
  rawMetrics: Partial<LearnerMetrics>,
  rawDeck: Partial<TopicDeck>
): FadingPrescription {
  const m = normalizeMetrics(rawMetrics);
  const deck = normalizeDeck(rawDeck);
  const rationale: string[] = [];
  let guidanceLevel: FadingPrescription['guidanceLevel'];
  let revealedRatio: number;

  if (classification.stage === 'novice') {
    guidanceLevel = 'worked-example';
    revealedRatio = 1;
    rationale.push('Start with full worked examples to reduce unproductive search.');
  } else if (classification.stage === 'transition') {
    guidanceLevel = 'completion-problem';
    revealedRatio = m.recentWorkedExamplesBeforeFailures >= 2 ? 0.65 : 0.5;
    rationale.push('Use completion problems because schemas are forming but independent retrieval is not yet reliable.');
  } else if (classification.stage === 'independent') {
    guidanceLevel = m.transferErrorRate > 0.4 ? 'near-transfer' : 'independent';
    revealedRatio = m.transferErrorRate > 0.4 ? 0.25 : 0;
    rationale.push('Shift most work to independent near-transfer practice while retaining brief comparison prompts.');
  } else {
    guidanceLevel = 'far-transfer';
    revealedRatio = 0;
    rationale.push('Use far-transfer probes because independent performance and confidence are strong.');
  }

  if (m.searchErrorRate + m.setupErrorRate > 1.1) {
    guidanceLevel = 'worked-example';
    revealedRatio = Math.max(revealedRatio, 0.85);
    rationale.push('Restore guidance because search/setup errors suggest cognitive overload.');
  }
  if (m.guidanceVisibleSuccessRate > 0.85 && m.independentSuccessRate > 0.75 && m.hintDemand < 0.25) {
    revealedRatio = Math.min(revealedRatio, 0.25);
    if (guidanceLevel === 'worked-example') guidanceLevel = 'completion-problem';
    rationale.push('Fade faster because visible examples appear redundant.');
  }

  const revealedSteps = Math.round(deck.totalSteps * revealedRatio);
  const maskedSteps = Math.max(0, deck.totalSteps - revealedSteps);
  const firstHidden = deck.stepLabels.slice(revealedSteps, Math.min(deck.totalSteps, revealedSteps + 3));
  const selfExplanationPrompts = firstHidden.length > 0
    ? firstHidden.map((step) => `Explain why the '${step}' step is valid before revealing help.`)
    : deck.stepLabels.slice(0, 3).map((step) => `Explain the purpose of '${step}' in the model solution.`);

  return { guidanceLevel, revealedSteps, maskedSteps, selfExplanationPrompts, rationale };
}

export function generateWarnings(rawMetrics: Partial<LearnerMetrics>): Warning[] {
  const m = normalizeMetrics(rawMetrics);
  const warnings: Warning[] = [];
  if (m.recentBlankProblemFailures >= 2 && m.hintDemand > 0.5) {
    warnings.push({
      kind: 'under-guidance',
      severity: 'high',
      message: 'Repeated blank-problem failures before schema formation indicate under-guidance.',
      action: 'Insert worked examples and completion problems before independent items.'
    });
  }
  if (m.searchErrorRate > 0.55 || m.setupErrorRate > 0.55) {
    warnings.push({
      kind: 'overload',
      severity: 'high',
      message: 'Search or setup errors are high enough to overload working memory.',
      action: 'Restore visible decision steps and reduce simultaneous new elements.'
    });
  }
  if (m.guidanceVisibleSuccessRate > 0.85 && m.independentSuccessRate > 0.75 && m.hintDemand < 0.25) {
    warnings.push({
      kind: 'expertise-reversal',
      severity: 'medium',
      message: 'Worked examples may now be redundant or distracting.',
      action: 'Mask most steps and move to independent or transfer items.'
    });
  }
  if (m.confidence > 0.75 && m.successRate < 0.55) {
    warnings.push({
      kind: 'illusion-of-understanding',
      severity: 'medium',
      message: 'Confidence is high despite low success.',
      action: 'Require self-explanation and prediction before showing steps.'
    });
  }
  if (m.transferErrorRate > 0.55 && m.independentSuccessRate > 0.65) {
    warnings.push({
      kind: 'transfer-fragility',
      severity: 'medium',
      message: 'Near practice works, but changed surfaces break the schema.',
      action: 'Add comparison prompts and labeled far-transfer probes rather than more identical examples.'
    });
  }
  return warnings;
}
