export type CheckStatus = 'pending' | 'passed' | 'blocked';
export type ReleaseStatus = 'reviewing' | 'on_hold' | 'approved' | 'rolled_back';
export type Action = 'approve' | 'hold' | 'rollback';

export const INITIAL_REVISION = 0;

export interface NewRelease {
  title: string;
  service: string;
  version: string;
  environment: 'Production' | 'Staging';
  owner: string;
  description: string;
  rollbackTrigger: string;
  rollbackSteps: string;
  checks: { label: string; owner: string; required: boolean }[];
}

type CheckDefinition = NewRelease['checks'][number];

export interface Check extends CheckDefinition {
  id: string;
  status: CheckStatus;
  evidence: string;
}

export interface Activity {
  id: string;
  kind: 'created' | 'check' | Action;
  title: string;
  detail: string;
  actor: string;
  at: string;
}

export interface Release extends Omit<NewRelease, 'checks'> {
  id: string;
  revision: number;
  status: ReleaseStatus;
  createdAt: string;
  updatedAt: string;
  checks: Check[];
  activity: Activity[];
}

export type ReleaseSummary = Omit<Release, 'activity' | 'rollbackSteps' | 'rollbackTrigger' | 'description'>;

export const checkLabels: Record<CheckStatus, string> = {
  pending: 'Pending',
  passed: 'Passed',
  blocked: 'Blocked',
};

export const releaseLabels: Record<ReleaseStatus, string> = {
  reviewing: 'In review',
  on_hold: 'On hold',
  approved: 'Approved',
  rolled_back: 'Rolled back',
};
