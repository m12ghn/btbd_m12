import type { MediaItem } from '../work/constants';

export const PRIORITY = [
  { value: 'low', label: 'Thấp', tone: 'muted' },
  { value: 'medium', label: 'Trung bình', tone: 'warn' },
  { value: 'high', label: 'Cao', tone: 'bad' },
] as const;
export const PRIORITY_MAP = Object.fromEntries(PRIORITY.map((p) => [p.value, p])) as Record<string, (typeof PRIORITY)[number]>;

export const ISSUE_STATUS: Record<string, [string, string]> = { open: ['Chưa xong', 'warn'], done: ['Hoàn tất', 'ok'] };

export type Member = { id: string; full_name: string | null; email: string };
export const memberName = (m: Member | null | undefined) => m?.full_name || m?.email?.split('@')[0] || '—';

export type Issue = {
  id: string;
  code: number;
  asset_code: string | null;
  machine: string | null;
  description: string;
  priority: 'low' | 'medium' | 'high';
  assignee_id: string | null;
  status: 'open' | 'done';
  completed_at: string | null;
  completed_by: string | null;
  created_by: string;
  created_at: string;
  media: MediaItem[];
};

export const ISSUE_SELECT =
  '*, creator:profiles!shift_issues_created_by_fkey(id,full_name,email), assignee:profiles!shift_issues_assignee_id_fkey(id,full_name,email), completer:profiles!shift_issues_completed_by_fkey(id,full_name,email)';
export type IssueRow = Issue & { creator: Member | null; assignee: Member | null; completer: Member | null };
