// Fixed list of course study-year tags (not tied to faculties).
export const COURSE_YEARS = [
  "1st YEAR",
  "2nd YEAR",
  "3rd YEAR",
  "4th YEAR",
  "5th YEAR",
  "6th YEAR",
  "Resident",
  "Doctors",
] as const;

export type CourseYear = (typeof COURSE_YEARS)[number];
