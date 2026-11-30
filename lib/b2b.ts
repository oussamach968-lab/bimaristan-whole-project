/** "For businesses" page: offers, prices and the earnings calculator (shared by the page and the server). */

export type B2BKind = "instructor" | "ebook" | "promote" | "academy";
export const B2B_KINDS: B2BKind[] = ["instructor", "ebook", "promote", "academy"];

export const B2B_PRICES = {
  instructor: { perUnit: 3000, storageGb: 100, sharePct: 18 }, // per course
  ebook: { perUnit: 1000, sharePct: 15 }, // per ebook
  promote: { day: 600, examDay: 2000 },
  academy: { flat: 10000, storageGb: 500, sharePct: 11, minCourses: 4 },
} as const;

export const B2B_TITLE: Record<B2BKind, string> = {
  instructor: "Register as an instructor",
  ebook: "Publish your ebook",
  promote: "Promote your business",
  academy: "Register as an academy",
};

export const B2B_SHORT: Record<B2BKind, string> = {
  instructor: "Instructor",
  ebook: "Ebook",
  promote: "Promotion",
  academy: "Academy",
};

/** Bimaristan's share of each sale (shown on the page; payouts are handled as today). */
export function sharePct(kind: B2BKind): number | null {
  if (kind === "instructor") return B2B_PRICES.instructor.sharePct;
  if (kind === "ebook") return B2B_PRICES.ebook.sharePct;
  if (kind === "academy") return B2B_PRICES.academy.sharePct;
  return null;
}

/** What the partner pays us up front (DZD). */
export function upfrontPrice(kind: B2BKind, opts: { quantity?: number | null; days?: number; examDays?: number }): number {
  const q = Math.max(1, Math.floor(opts.quantity ?? 1));
  if (kind === "instructor") return B2B_PRICES.instructor.perUnit * q;
  if (kind === "ebook") return B2B_PRICES.ebook.perUnit * q;
  if (kind === "academy") return B2B_PRICES.academy.flat;
  return (opts.days ?? 0) * B2B_PRICES.promote.day + (opts.examDays ?? 0) * B2B_PRICES.promote.examDay;
}

export type Earning = { students: number; gross: number; ours: number; yours: number };

/** Sales of one course / ebook at `price` to `students` students. Amounts are rounded to the dinar. */
export function earning(price: number, students: number, pct: number): Earning {
  const gross = Math.max(0, Math.round(price)) * Math.max(0, Math.floor(students));
  const ours = Math.round((gross * pct) / 100);
  return { students: Math.max(0, Math.floor(students)), gross, ours, yours: gross - ours };
}

export const STUDENT_STEPS = [10, 50, 100, 250, 500, 1000];

export const dzd = (n: number) => `${Math.round(n).toLocaleString("fr-DZ").replace(/ | /g, " ")} DA`;

/** The 69 wilayas (numbers 59–69 are the wilayas created in 2025). */
export const WILAYAS = [
  "Adrar", "Chlef", "Laghouat", "Oum El Bouaghi", "Batna", "Béjaïa", "Biskra", "Béchar", "Blida", "Bouira",
  "Tamanrasset", "Tébessa", "Tlemcen", "Tiaret", "Tizi Ouzou", "Alger", "Djelfa", "Jijel", "Sétif", "Saïda",
  "Skikda", "Sidi Bel Abbès", "Annaba", "Guelma", "Constantine", "Médéa", "Mostaganem", "M'Sila", "Mascara", "Ouargla",
  "Oran", "El Bayadh", "Illizi", "Bordj Bou Arréridj", "Boumerdès", "El Tarf", "Tindouf", "Tissemsilt", "El Oued", "Khenchela",
  "Souk Ahras", "Tipaza", "Mila", "Aïn Defla", "Naâma", "Aïn Témouchent", "Ghardaïa", "Relizane", "Timimoun", "Bordj Badji Mokhtar",
  "Ouled Djellal", "Béni Abbès", "In Salah", "In Guezzam", "Touggourt", "Djanet", "El M'Ghair", "El Meniaa",
  "Aflou", "El Abiodh Sidi Cheikh", "El Aricha", "El Kantara", "Barika", "Bou Saâda", "Bir El Ater", "Ksar El Boukhari", "Ksar Chellala", "Aïn Oussara", "Messaad",
].map((name, i) => `${String(i + 1).padStart(2, "0")} - ${name}`);

export const BUSINESS_TYPES: Record<B2BKind, string[]> = {
  instructor: ["Doctor / resident", "Teacher (university)", "Student tutor", "Other"],
  ebook: ["Author (doctor)", "Author (student)", "Publisher", "Other"],
  promote: ["Library / bookshop", "Medical equipment", "Clinic / laboratory", "Training / school", "Food / café", "Other"],
  academy: ["Private academy", "Training center", "Association", "Other"],
};

export type PromoDay = { day: string; exam: boolean; taken: boolean };
