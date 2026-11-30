"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createStaffUser, type CreateStaffResult } from "./actions";

export function CreateStaffForm() {
  const [state, setState] = useState<CreateStaffResult | undefined>(undefined);
  const [pending, startTransition] = useTransition();
  const [role, setRole] = useState("instructor");

  return (
    <div className="rounded-xl border border-qcm-line bg-card p-6 dark:border-white/10">
      <h2 className="text-xl font-semibold text-foreground">
        Create a team member
      </h2>
      <p className="mt-1 text-sm text-qcm-muted dark:text-foreground/70">
        Creates a Mod or Instructor account. They sign in with the temporary
        password shown after creation.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const fd = new FormData(form);
          setState(undefined);
          startTransition(async () => {
            const res = await createStaffUser(undefined, fd);
            setState(res);
            if (res.ok) form.reset();
          });
        }}
        className="mt-6 flex flex-col gap-4"
      >
        <div>
          <Label htmlFor="full_name">Full name</Label>
          <Input id="full_name" name="full_name" placeholder="Dr. Jane Doe" className="mt-2" />
        </div>
        <div>
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" required placeholder="jane@bimaristan.dz" className="mt-2" />
        </div>
        <div>
          <Label htmlFor="role">Role</Label>
          <select
            id="role"
            name="role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="mt-2 h-12 w-full rounded-lg border border-qcm-line bg-card px-3 text-base text-foreground dark:border-white/10"
          >
            <option value="instructor">Instructor (creates own courses, sees revenue)</option>
            <option value="mod">Mod (adds courses & MCQs for review)</option>
          </select>
        </div>

        {role === "instructor" && (
          <fieldset className="rounded-lg border border-qcm-line p-4 dark:border-white/10" data-testid="staff-account-fields">
            <legend className="px-1 text-sm font-semibold text-foreground">BaridiMob / CCP account (required)</legend>
            <p className="mb-3 text-xs text-qcm-muted dark:text-foreground/60">Students who pay for this instructor&apos;s courses by BaridiMob / CCP send the money here.</p>
            <div className="flex flex-col gap-3">
              <div>
                <Label htmlFor="holder_name">Account holder name</Label>
                <Input id="holder_name" name="holder_name" className="mt-2" />
              </div>
              <div>
                <Label htmlFor="baridimob_rip">BaridiMob RIP (20 digits)</Label>
                <Input id="baridimob_rip" name="baridimob_rip" inputMode="numeric" className="mt-2 font-mono" />
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_88px] gap-3">
                <div>
                  <Label htmlFor="ccp_number">CCP number</Label>
                  <Input id="ccp_number" name="ccp_number" inputMode="numeric" className="mt-2 font-mono" />
                </div>
                <div>
                  <Label htmlFor="ccp_key">Key</Label>
                  <Input id="ccp_key" name="ccp_key" inputMode="numeric" maxLength={2} className="mt-2 font-mono" />
                </div>
              </div>
              <p className="text-xs text-qcm-muted dark:text-foreground/60">Fill the RIP, the CCP with its key, or both.</p>
            </div>
          </fieldset>
        )}

        <Button type="submit" variant="submit" size="xl" disabled={pending} className="mt-2">
          {pending ? "Creating…" : "Create account"}
        </Button>
      </form>

      {state?.ok === true && (
        <div className="mt-6 rounded-lg bg-positive/10 p-4 text-sm">
          <p className="font-semibold text-positive-deep dark:text-positive">
            Account created for {state.email}
          </p>
          <p className="mt-1 text-qcm-ink dark:text-foreground">
            Temporary password:{" "}
            <code className="rounded bg-black/5 px-2 py-0.5 font-mono dark:bg-white/10">
              {state.tempPassword}
            </code>
          </p>
          <p className="mt-1 text-qcm-muted dark:text-foreground/60">
            Share this securely. Ask them to change it after first sign-in.
          </p>
        </div>
      )}
      {state?.ok === false && (
        <p role="alert" className="mt-6 rounded-lg bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
          {state.error}
        </p>
      )}
    </div>
  );
}
