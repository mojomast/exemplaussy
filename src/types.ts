export type LearnerStage = 'novice' | 'transition' | 'independent' | 'transfer-ready';

export type GuidanceLevel =
  | 'worked-example'
  | 'completion-problem'
  | 'near-transfer'
  | 'independent'
  | 'far-transfer';

export type ErrorType =
  | 'none'
  | 'method-selection'
  | 'setup'
  | 'transformation'
  | 'computation'
  | 'checking'
  | 'explanation'
  | 'transfer'
  | 'copying-recognition';

export interface LearnerMetrics {
  successRate: number;
  hintDemand: number;
  searchErrorRate: number;
  setupErrorRate: number;
  transferErrorRate: number;
  computationErrorRate: number;
  confidence: number;
  independentSuccessRate: number;
  selfExplanationScore: number;
  consecutiveIndependentSuccesses: number;
  guidanceVisibleSuccessRate: number;
  recentBlankProblemFailures: number;
  recentWorkedExamplesBeforeFailures: number;
}

export interface TopicDeck {
  subject: string;
  problemFamily: string;
  sessionMinutes: number;
  totalSteps: number;
  stepLabels: string[];
}

export interface StageClassification {
  stage: LearnerStage;
  score: number;
  rationale: string[];
}

export interface FadingPrescription {
  guidanceLevel: GuidanceLevel;
  revealedSteps: number;
  maskedSteps: number;
  selfExplanationPrompts: string[];
  rationale: string[];
}

export interface Warning {
  kind: 'under-guidance' | 'expertise-reversal' | 'overload' | 'illusion-of-understanding' | 'transfer-fragility';
  severity: 'low' | 'medium' | 'high';
  message: string;
  action: string;
}

export interface SessionItem {
  id: number;
  type: GuidanceLevel;
  label: string;
  revealedSteps: number;
  maskedSteps: number;
  rationale: string;
  prompt: string;
}

export interface SessionPlan {
  deck: TopicDeck;
  classification: StageClassification;
  prescription: FadingPrescription;
  warnings: Warning[];
  items: SessionItem[];
  parentTeacherCard: string;
  nextSessionRecommendation: string;
}
