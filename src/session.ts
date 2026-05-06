import type { LearnerMetrics, SessionItem, SessionPlan, TopicDeck } from './types';
import { classifyLearner } from './learner';
import { generateWarnings, normalizeDeck, prescribeFading } from './fading';

export function itemCounts(stage: SessionPlan['classification']['stage'], minutes: number): Record<SessionItem['type'], number> {
  const scale = minutes >= 50 ? 2 : 1;
  const base: Record<SessionItem['type'], number> = {
    'worked-example': 0,
    'completion-problem': 0,
    'near-transfer': 0,
    independent: 0,
    'far-transfer': 0
  };
  if (stage === 'novice') return { ...base, 'worked-example': 2 * scale, 'completion-problem': 2 * scale, 'near-transfer': 1, independent: 0, 'far-transfer': 0 };
  if (stage === 'transition') return { ...base, 'worked-example': 1, 'completion-problem': 3 * scale, 'near-transfer': 2 * scale, independent: 1, 'far-transfer': 0 };
  if (stage === 'independent') return { ...base, 'worked-example': 0, 'completion-problem': 1, 'near-transfer': 3 * scale, independent: 3 * scale, 'far-transfer': 1 };
  return { ...base, 'worked-example': 0, 'completion-problem': 0, 'near-transfer': 2, independent: 3 * scale, 'far-transfer': 2 * scale };
}

export function generateSessionPlan(rawDeck: Partial<TopicDeck>, rawMetrics: Partial<LearnerMetrics>): SessionPlan {
  const deck = normalizeDeck(rawDeck);
  const classification = classifyLearner(rawMetrics);
  const prescription = prescribeFading(classification, rawMetrics, deck);
  const warnings = generateWarnings(rawMetrics);
  const counts = itemCounts(classification.stage, deck.sessionMinutes);
  const items: SessionItem[] = [];
  let id = 1;

  const pushItems = (type: SessionItem['type'], count: number): void => {
    for (let i = 0; i < count; i += 1) {
      const isGuided = type === 'worked-example' || type === 'completion-problem';
      const revealedSteps = type === 'worked-example'
        ? deck.totalSteps
        : type === 'completion-problem'
          ? Math.max(1, Math.ceil(deck.totalSteps / 2))
          : type === 'near-transfer'
            ? Math.min(2, deck.totalSteps)
            : 0;
      const maskedSteps = Math.max(0, deck.totalSteps - revealedSteps);
      items.push({
        id: id++,
        type,
        label: `${deck.problemFamily} ${type.replace('-', ' ')} #${i + 1}`,
        revealedSteps,
        maskedSteps,
        rationale: isGuided
          ? 'Visible steps are used to manage intrinsic load while the learner explains choices.'
          : type === 'far-transfer'
            ? 'Changed surface features test whether the schema travels beyond near matches.'
            : 'Independent retrieval checks whether guidance can remain faded.',
        prompt: type === 'worked-example'
          ? 'Study the model, then explain why each decision step was chosen.'
          : type === 'completion-problem'
            ? 'Fill the masked steps before checking the model.'
            : type === 'far-transfer'
              ? 'Name what changed from the examples and what stayed structurally identical.'
              : 'Solve before looking back at any example.'
      });
    }
  };

  (['worked-example', 'completion-problem', 'near-transfer', 'independent', 'far-transfer'] as const).forEach((type) => pushItems(type, counts[type]));

  const warningLine = warnings.length > 0 ? warnings.map((w) => `${w.kind}: ${w.action}`).join(' ') : 'No major safety warning; continue monitoring load and confidence.';
  const parentTeacherCard = [
    `${deck.subject} — ${deck.problemFamily}`,
    `Stage: ${classification.stage}. Primary guidance: ${prescription.guidanceLevel}.`,
    `Today: ${items.length} items, ${prescription.revealedSteps}/${deck.totalSteps} steps initially revealed.`,
    `Watch for: ${warningLine}`
  ].join('\n');

  const nextSessionRecommendation = warnings.some((w) => w.kind === 'overload' || w.kind === 'under-guidance')
    ? 'Next time, move one rung up the fading ladder and keep decision/setup steps visible.'
    : warnings.some((w) => w.kind === 'expertise-reversal')
      ? 'Next time, fade faster: use completion, independent, and transfer items before any full example.'
      : classification.stage === 'transfer-ready'
        ? 'Next time, prioritize mixed far-transfer probes and brief self-explanation checks.'
        : 'Next time, keep the same rung unless independent success improves or errors spike.';

  return { deck, classification, prescription, warnings, items, parentTeacherCard, nextSessionRecommendation };
}

export function exportPlanJSON(plan: SessionPlan): string {
  return JSON.stringify(plan, null, 2);
}

export function exportPlanMarkdown(plan: SessionPlan): string {
  const warningText = plan.warnings.length
    ? plan.warnings.map((w) => `- **${w.kind} (${w.severity})**: ${w.message} Action: ${w.action}`).join('\n')
    : '- No major warning.';
  const items = plan.items.map((item) => `- ${item.id}. ${item.type}: ${item.label} — show ${item.revealedSteps}, mask ${item.maskedSteps}. ${item.prompt}`).join('\n');
  return `# Exempla Session Plan\n\n## Deck\n${plan.deck.subject}: ${plan.deck.problemFamily}\n\n## Classification\n${plan.classification.stage} (${plan.classification.score.toFixed(2)})\n\n## Prescription\n${plan.prescription.guidanceLevel}: reveal ${plan.prescription.revealedSteps}, mask ${plan.prescription.maskedSteps}.\n\n## Warnings\n${warningText}\n\n## Practice Sequence\n${items}\n\n## Parent/Teacher Card\n\`\`\`\n${plan.parentTeacherCard}\n\`\`\`\n\n## Next Session\n${plan.nextSessionRecommendation}\n`;
}
