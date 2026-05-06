import type { LearnerMetrics, SessionPlan, TopicDeck } from './types';

const KEY = 'exempla:last-plan';

export interface SavedState {
  deck: TopicDeck;
  metrics: LearnerMetrics;
  plan: SessionPlan;
}

export function saveState(state: SavedState): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function loadState(): SavedState | null {
  if (typeof localStorage === 'undefined') return null;
  const raw = localStorage.getItem(KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SavedState;
  } catch {
    localStorage.removeItem(KEY);
    return null;
  }
}
