/**
 * Hand-written types aligned to your real Bimaristan schema.
 * Regenerate the full set anytime with:
 *   npx supabase gen types typescript --project-id <ref> > lib/supabase/types.ts
 */

// Your user_role enum, extended by migration 0001.
export type UserRole =
  | "student"
  | "instructor"
  | "admin"
  | "mod"
  | "super_admin";

export type UserStatus = "pending" | "active" | "suspended" | "deleted";

export type CourseStatus =
  | "draft"
  | "pending_review"
  | "published"
  | "unpublished"
  | "archived";

export type AppUser = {
  id: string;
  email: string;
  phone: string | null;
  full_name: string | null;
  role: UserRole;
  status: UserStatus;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
};

export type Wallet = {
  id: string;
  user_id: string;
  balance: number;
  currency: string;
  status: string;
  created_at: string;
  updated_at: string;
};

type Table<Row, Insert = Partial<Row>, Update = Partial<Row>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
};

export type Database = {
  public: {
    Tables: {
      users: Table<AppUser>;
      wallets: Table<Wallet>;
    };
    Functions: {
      current_user_role: { Args: Record<string, never>; Returns: UserRole };
      is_super_admin: { Args: Record<string, never>; Returns: boolean };
      is_staff: { Args: Record<string, never>; Returns: boolean };
      is_instructor: { Args: Record<string, never>; Returns: boolean };
    };
    Enums: {
      user_role: UserRole;
      user_status: UserStatus;
      course_status: CourseStatus;
    };
  };
};
