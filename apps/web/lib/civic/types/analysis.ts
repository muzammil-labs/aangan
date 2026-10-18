// types/analysis.ts
export interface BoundingBox {
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
  mask?: string;
}

export interface Detection {
  boundingBox: BoundingBox;
  category: string;
  confidence: number;
  severity: number;
}

export interface ClassifyResult {
  category: string;
  description: string;
  confidence: number;
  severity?: number;
  boundingBox?: BoundingBox | null;
  detections?: Detection[];
}

// Client-side view of the `result` payloads streamed by /api/analyze. Every field is
// optional because results arrive per step (and as retry notices), so consumers read
// them defensively.

export interface DuplicateCheckResult {
  duplicatesFound?: number;
  nearbyReports?: unknown[];
}

export interface SeveritySource {
  uri: string;
  title?: string;
}

export interface SeverityResult {
  urgencyScore?: number;
  assessment?: string;
  grounded?: boolean;
  sources?: SeveritySource[];
  resolutionTimeEstimate?: string | null;
  policyContext?: string | null;
  category?: string;
  debugError?: string;
}

export interface FinalReportResult {
  department?: string;
  report?: {
    department?: string;
    reportText?: string;
    text?: string;
    severity?: number;
    debugError?: string;
  };
  reportText?: string;
  severity?: number;
  duplicateNote?: string;
  urgencyScore?: number;
}

export interface RetryNotice {
  __retryMessage?: string;
}

export type StepResult = Partial<ClassifyResult> &
  DuplicateCheckResult &
  SeverityResult &
  FinalReportResult &
  RetryNotice;

export interface AnalysisStep {
  step: string;
  result: StepResult;
}
