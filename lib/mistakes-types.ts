/** Shapes returned by qcm_mistakes_list (SQL 0040). */

export type MistakeOption = { text: string | null; textEn: string | null };

export type MistakeEntry = {
  questionId: string;
  questionText: string | null;
  questionTextEn: string | null;
  explanation: string | null;
  explanationEn: string | null;
  answeredAt: string;
  moduleId: string | null;
  moduleTitle: string | null;
  lessonTitle: string | null;
  unitTitle: string | null;
  yearLabel: string | null;
  facultyName: string | null;
  selected: MistakeOption[];
  correct: MistakeOption[];
  /** Ids of the student's flashcard decks that already hold this question. */
  deckIds: string[];
};

export type MistakeModuleFilter = { id: string | null; title: string; count: number };

export type MistakesPage = {
  totalAll: number;
  total: number;
  modules: MistakeModuleFilter[];
  items: MistakeEntry[];
};

export const MISTAKES_PAGE_SIZE = 20;
