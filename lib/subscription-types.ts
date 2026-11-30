// Pure, client-safe subscription types & constants (no server imports).

export type PlanDuration = "1month" | "6months" | "1year";

export const DURATION_LABEL: Record<PlanDuration, string> = {
  "1month": "1 Month",
  "6months": "6 Months",
  "1year": "1 Year",
};

export const DURATION_DAYS: Record<PlanDuration, number> = {
  "1month": 30,
  "6months": 182,
  "1year": 365,
};

export type SubFaculty = { id: string; name: string };
export type SubYear = { id: string; label: string; facultyId: string };
export type SubPlan = {
  id: string;
  facultyId: string;
  yearId: string;
  duration: PlanDuration;
  price: number;
};
