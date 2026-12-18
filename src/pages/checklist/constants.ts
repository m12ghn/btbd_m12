import type { MediaItem } from '../work/constants';

export const PRIORITY = [
  { value: 'low', label: 'Thấp', tone: 'muted' },
  { value: 'medium', label: 'Trung bình', tone: 'warn' },
  { value: 'high', label: 'Cao', tone: 'bad' },
] as const;
export const PRIORITY_MAP = Object.fromEntries(PRIORITY.map((p) => [p.value, p])) as Record<string, (typeof PRIORITY)[number]>;

export const ISSUE_STATUS: Record<string, [string, string]> = { open: ['Chưa xong', 'warn'], done: ['Hoàn tất', 'ok'] };

/** task = công việc (giao người, hạn, hoàn tất); incident = sự vụ (chỉ ghi nhận) */
export type Kind = 'task' | 'incident';

export type Member = { id: string; full_name: string | null; email: string };
export const memberName = (m: Member | null | undefined) => m?.full_name || m?.email?.split('@')[0] || '—';
export const namesOf = (ids: string[] | null | undefined, members: Member[]) =>
  (ids ?? []).map((id) => memberName(members.find((m) => m.id === id)));

export type Issue = {
  id: string;
  hidden_at: string | null;
  code: number;
  kind: Kind;
  asset_code: string | null;
  machine: string | null;
  description: string;
  priority: 'low' | 'medium' | 'high';
  assignee_ids: string[];
  due_at: string | null;
  status: 'open' | 'done';
  completed_at: string | null;
  completed_by: string | null;
  created_by: string;
  created_at: string;
  media: MediaItem[];
};

export const issueCode = (k: Kind) => (k === 'incident' ? 'SV' : 'VC');
export const isOverdue = (r: Issue) => r.status === 'open' && !!r.due_at && new Date(r.due_at).getTime() < Date.now();

export const ISSUE_SELECT =
  '*, creator:profiles!shift_issues_created_by_fkey(id,full_name,email), completer:profiles!shift_issues_completed_by_fkey(id,full_name,email)';
export type IssueRow = Issue & { creator: Member | null; completer: Member | null };
