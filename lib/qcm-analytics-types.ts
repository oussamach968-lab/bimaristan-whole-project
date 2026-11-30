/** Raw shapes returned by the database functions in migration 0032. */

export type AnalyticsOverviewRaw = {
  today: string; // 'YYYY-MM-DD' in the analytics time zone
  answered: number;
  correct: number;
  skipped: number;
  distinct_questions: number;
  active_days: number;
  last7: number;
  prev7: number;
  first_day: string | null;
  last_day: string | null;
};

export type DailyRow = {
  activity_day: string; // 'YYYY-MM-DD'
  answered_count: number;
  correct_count: number;
};

export type ModuleRow = {
  module_id: string;
  module_title: string | null;
  unit_title: string | null;
  year_label: string | null;
  faculty_name: string | null;
  answered_count: number;
  correct_count: number;
};

export type MistakeItem = {
  question_id: string;
  question_text: string | null;
  answered_at: string;
  module_id: string | null;
  module_title: string | null;
  lesson_title: string | null;
  unit_title: string | null;
  year_label: string | null;
  faculty_name: string | null;
  selected: string[];
  correct: string[];
};

export type MistakesRaw = { total: number; items: MistakeItem[] };

/** Everything the dashboard section needs, already loaded. */
export type AnalyticsData = {
  overview: AnalyticsOverviewRaw;
  daily: DailyRow[];
  modules: ModuleRow[];
  mistakes: MistakesRaw;
};

export type AnalyticsResult =
  | { ok: true; data: AnalyticsData }
  | { ok: false };
