export const STEPS = [
  'Review and merge release changes',
  'Run automated tests',
  'Update release notes',
  'Build release artifacts',
  'Verify staging deployment',
  'Prepare database migrations',
  'Deploy to production',
  'Run post-deployment checks'
] as const;

export type Status = 'planned' | 'ongoing' | 'done';

export const ALL_STEPS = (1 << STEPS.length) - 1;

export function statusOf(mask: number): Status {
  return mask === 0 ? 'planned' : mask === ALL_STEPS ? 'done' : 'ongoing';
}

export function completedSteps(mask: number): number[] {
  return STEPS.flatMap((_, index) => mask & (1 << index) ? [index] : []);
}

export interface Release {
  id: string;
  name: string;
  date: string;
  status: Status;
  additionalInfo: string;
  completedSteps: number[];
}
