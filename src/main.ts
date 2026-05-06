import './style.css';
import type { LearnerMetrics, SessionPlan, TopicDeck } from './types';
import { DEFAULT_METRICS, normalizeMetrics } from './learner';
import { defaultDeck, normalizeDeck } from './fading';
import { exportPlanJSON, exportPlanMarkdown, generateSessionPlan } from './session';
import { loadState, saveState } from './storage';

const saved = loadState();
let currentPlan: SessionPlan | null = saved?.plan ?? null;

const deck = saved?.deck ?? defaultDeck();
const metrics = saved?.metrics ?? DEFAULT_METRICS;

function input(id: string, value: string | number, attrs = ''): string {
  return `<label for="${id}">${labelText(id)}<input id="${id}" value="${value}" ${attrs}></label>`;
}

function labelText(id: string): string {
  return id
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (c) => c.toUpperCase())
    .replace('Rate', 'rate')
    .replace('Problem Family', 'Problem family');
}

function renderShell(): void {
  const app = document.querySelector<HTMLDivElement>('#app');
  if (!app) throw new Error('App root missing');
  app.innerHTML = `
    <main class="app">
      <section class="hero">
        <h1>Exempla</h1>
        <p>A local-first worked-example fading planner. Enter recent learning signals and Exempla produces a deterministic session recipe: examples, completion problems, transfer probes, step masks, and cognitive-load warnings.</p>
      </section>
      <section class="grid">
        <form id="planner" class="card">
          <h2>Session inputs</h2>
          <div class="form-grid">
            ${input('subject', deck.subject)}
            ${input('problemFamily', deck.problemFamily)}
            ${input('sessionMinutes', deck.sessionMinutes, 'type="number" min="10" max="120"')}
            ${input('totalSteps', deck.totalSteps, 'type="number" min="3" max="12"')}
            <label class="full" for="stepLabels">Step labels<textarea id="stepLabels">${deck.stepLabels.join('\n')}</textarea></label>
            ${metricInput('successRate', metrics.successRate)}
            ${metricInput('hintDemand', metrics.hintDemand)}
            ${metricInput('searchErrorRate', metrics.searchErrorRate)}
            ${metricInput('setupErrorRate', metrics.setupErrorRate)}
            ${metricInput('transferErrorRate', metrics.transferErrorRate)}
            ${metricInput('computationErrorRate', metrics.computationErrorRate)}
            ${metricInput('confidence', metrics.confidence)}
            ${metricInput('independentSuccessRate', metrics.independentSuccessRate)}
            ${metricInput('selfExplanationScore', metrics.selfExplanationScore)}
            ${input('consecutiveIndependentSuccesses', metrics.consecutiveIndependentSuccesses, 'type="number" min="0"')}
            ${metricInput('guidanceVisibleSuccessRate', metrics.guidanceVisibleSuccessRate)}
            ${input('recentBlankProblemFailures', metrics.recentBlankProblemFailures, 'type="number" min="0"')}
            ${input('recentWorkedExamplesBeforeFailures', metrics.recentWorkedExamplesBeforeFailures, 'type="number" min="0"')}
          </div>
          <div class="actions">
            <button type="submit">Generate plan</button>
            <button type="button" class="secondary" id="loadNovice">Novice fixture</button>
            <button type="button" class="secondary" id="loadExpert">Expert fixture</button>
          </div>
        </form>
        <section id="output" class="card" aria-live="polite"></section>
      </section>
      <p class="disclaimer">Education disclaimer: Exempla is a planning aid, not a diagnostic tool, grading authority, or replacement for teachers/tutors. Keep student records local and use professional judgment for high-stakes decisions.</p>
    </main>`;

  document.querySelector<HTMLFormElement>('#planner')?.addEventListener('submit', (event) => {
    event.preventDefault();
    generateFromForm();
  });
  document.querySelector<HTMLButtonElement>('#loadNovice')?.addEventListener('click', () => applyFixture('novice'));
  document.querySelector<HTMLButtonElement>('#loadExpert')?.addEventListener('click', () => applyFixture('expert'));
  if (currentPlan) renderPlan(currentPlan); else generateFromForm();
}

function metricInput(id: keyof LearnerMetrics, value: number): string {
  return input(id, value, 'type="number" min="0" max="1" step="0.05"');
}

function value(id: string): string {
  return (document.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${id}`)?.value ?? '').trim();
}

function numberValue(id: string): number {
  return Number(value(id));
}

function collectDeck(): TopicDeck {
  return normalizeDeck({
    subject: value('subject'),
    problemFamily: value('problemFamily'),
    sessionMinutes: numberValue('sessionMinutes'),
    totalSteps: numberValue('totalSteps'),
    stepLabels: value('stepLabels').split('\n')
  });
}

function collectMetrics(): LearnerMetrics {
  return normalizeMetrics({
    successRate: numberValue('successRate'),
    hintDemand: numberValue('hintDemand'),
    searchErrorRate: numberValue('searchErrorRate'),
    setupErrorRate: numberValue('setupErrorRate'),
    transferErrorRate: numberValue('transferErrorRate'),
    computationErrorRate: numberValue('computationErrorRate'),
    confidence: numberValue('confidence'),
    independentSuccessRate: numberValue('independentSuccessRate'),
    selfExplanationScore: numberValue('selfExplanationScore'),
    consecutiveIndependentSuccesses: numberValue('consecutiveIndependentSuccesses'),
    guidanceVisibleSuccessRate: numberValue('guidanceVisibleSuccessRate'),
    recentBlankProblemFailures: numberValue('recentBlankProblemFailures'),
    recentWorkedExamplesBeforeFailures: numberValue('recentWorkedExamplesBeforeFailures')
  });
}

function generateFromForm(): void {
  const deck = collectDeck();
  const metrics = collectMetrics();
  currentPlan = generateSessionPlan(deck, metrics);
  saveState({ deck, metrics, plan: currentPlan });
  renderPlan(currentPlan);
}

function renderPlan(plan: SessionPlan): void {
  const output = document.querySelector<HTMLDivElement>('#output');
  if (!output) return;
  const ladder = ['worked-example', 'completion-problem', 'near-transfer', 'independent', 'far-transfer'] as const;
  output.innerHTML = `
    <h2>Plan</h2>
    <span class="pill">Stage: ${plan.classification.stage}</span>
    <span class="pill">Readiness: ${plan.classification.score.toFixed(2)}</span>
    <span class="pill">Primary rung: ${plan.prescription.guidanceLevel}</span>
    <h3>Fading ladder</h3>
    <div class="ladder">${ladder.map((rung, index) => {
      const revealPercent = Math.max(0, 100 - index * 25);
      const active = plan.prescription.guidanceLevel === rung ? ' active' : '';
      return `<div class="rung"><div class="rung-name">${rung}</div><div class="bar${active}"><span style="width:${revealPercent}%"></span></div></div>`;
    }).join('')}</div>
    <p><strong>Step mask:</strong> reveal ${plan.prescription.revealedSteps}, mask ${plan.prescription.maskedSteps}.</p>
    <h3>Warnings</h3>
    ${plan.warnings.length ? plan.warnings.map((w) => `<div class="warning"><strong>${w.kind} (${w.severity})</strong><br>${w.message}<br><em>${w.action}</em></div>`).join('') : '<p>No major warning.</p>'}
    <h3>Practice sequence</h3>
    ${plan.items.map((item) => `<article class="item"><div class="item-id">${item.id}</div><div><strong>${item.type}</strong>: ${item.label}<br>Show ${item.revealedSteps}, mask ${item.maskedSteps}. ${item.prompt}<br><small>${item.rationale}</small></div></article>`).join('')}
    <h3>Parent/teacher card</h3>
    <pre>${plan.parentTeacherCard}</pre>
    <div class="actions">
      <button type="button" id="copyJson">Copy JSON</button>
      <button type="button" class="secondary" id="copyMarkdown">Copy Markdown</button>
    </div>
    <p><strong>Next:</strong> ${plan.nextSessionRecommendation}</p>`;
  document.querySelector<HTMLButtonElement>('#copyJson')?.addEventListener('click', () => copy(exportPlanJSON(plan)));
  document.querySelector<HTMLButtonElement>('#copyMarkdown')?.addEventListener('click', () => copy(exportPlanMarkdown(plan)));
}

function copy(text: string): void {
  void navigator.clipboard?.writeText(text);
}

function setFormValues(deck: TopicDeck, metrics: LearnerMetrics): void {
  Object.entries({ ...deck, ...metrics }).forEach(([key, val]) => {
    const el = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${key}`);
    if (!el) return;
    if (key === 'stepLabels' && Array.isArray(val)) el.value = val.join('\n');
    else el.value = String(val);
  });
  const stepArea = document.querySelector<HTMLTextAreaElement>('#stepLabels');
  if (stepArea) stepArea.value = deck.stepLabels.join('\n');
}

function applyFixture(kind: 'novice' | 'expert'): void {
  const fixtureMetrics = kind === 'novice'
    ? normalizeMetrics({ successRate: 0.25, hintDemand: 0.85, searchErrorRate: 0.7, setupErrorRate: 0.65, confidence: 0.3, independentSuccessRate: 0.1, recentBlankProblemFailures: 4 })
    : normalizeMetrics({ successRate: 0.92, hintDemand: 0.05, searchErrorRate: 0.05, setupErrorRate: 0.05, transferErrorRate: 0.18, confidence: 0.88, independentSuccessRate: 0.9, selfExplanationScore: 0.85, consecutiveIndependentSuccesses: 5, guidanceVisibleSuccessRate: 0.95 });
  const fixtureDeck = collectDeck();
  setFormValues(fixtureDeck, fixtureMetrics);
  generateFromForm();
}

renderShell();
