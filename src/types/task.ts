export type Priority = 'low' | 'medium' | 'high';

export type FilterTab = 'open' | 'completed' | 'all';

export interface Task {
  id: string;
  user_id: string;
  title: string;
  notes: string;
  due_date: string | null; // SQL DATE: YYYY-MM-DD
  priority: Priority;
  completed_at: string | null; // ISO timestamptz
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface TaskEditDraft {
  title: string;
  notes: string;
  due_date: string | null;
  priority: Priority;
}
