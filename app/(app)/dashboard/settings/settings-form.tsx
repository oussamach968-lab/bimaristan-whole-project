"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, User as UserIcon } from "lucide-react";

import { updateProfile, changePassword } from "./actions";
import { AvatarGrid } from "@/components/avatars/avatar-grid";
import { isPresetAvatar } from "@/lib/avatars";

import { T, useT } from "@/components/i18n/lang-provider";
export function SettingsForm({
  initialName,
  initialAvatar,
  email,
  role,
}: {
  initialName: string;
  initialAvatar: string;
  email: string;
  role: string;
}) {
  const tUi = useT();
  const router = useRouter();

  // Profile
  const [name, setName] = useState(initialName);
  const [avatar, setAvatar] = useState(initialAvatar);
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [savingProfile, startProfile] = useTransition();

  // Password
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [savingPw, startPw] = useTransition();

  function saveProfile() {
    setProfileMsg(null);
    startProfile(async () => {
      const res = await updateProfile(name, avatar);
      if (res.ok) {
        setProfileMsg({ ok: true, text: "Profile updated." });
        router.refresh();
      } else {
        setProfileMsg({ ok: false, text: res.error });
      }
    });
  }

  function savePassword() {
    setPwMsg(null);
    if (next !== confirm) {
      setPwMsg({ ok: false, text: "New passwords don't match." });
      return;
    }
    startPw(async () => {
      const res = await changePassword(current, next);
      if (res.ok) {
        setPwMsg({ ok: true, text: "Password changed." });
        setCurrent("");
        setNext("");
        setConfirm("");
      } else {
        setPwMsg({ ok: false, text: res.error });
      }
    });
  }

  const inputClass =
    "mt-1 w-full rounded-lg border border-qcm-line bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:border-qcm-blue dark:border-white/15";

  return (
    <div className="max-w-2xl space-y-8">
      {/* Profile */}
      <section className="rounded-xl border border-qcm-line bg-card p-6 dark:border-white/10">
        <h2 className="text-lg font-semibold text-foreground"><T>Profile</T></h2>

        <div className="mt-5 flex items-center gap-4">
          <span className="flex size-16 items-center justify-center overflow-hidden rounded-full bg-qcm-blue/10 text-qcm-blue">
            {avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatar} alt="" className="size-16 object-cover" />
            ) : (
              <UserIcon className="size-7" />
            )}
          </span>
          <div className="text-sm text-qcm-muted dark:text-foreground/60">
            <T>Choose an avatar below, or paste a link to your own photo.</T>
          </div>
        </div>

        <div className="mt-4">
          <AvatarGrid value={isPresetAvatar(avatar) ? avatar : null} onChange={(src) => setAvatar(src)} />
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <label className="text-sm font-medium text-foreground"><T>Full name</T></label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputClass}
              placeholder={tUi("Your name")}
            />
          </div>
          <div>
            <label className="text-sm font-medium text-foreground"><T>Or use your own photo link</T></label>
            <input
              value={isPresetAvatar(avatar) ? "" : avatar}
              onChange={(e) => setAvatar(e.target.value)}
              className={inputClass}
              placeholder={tUi("https://…/photo.jpg")}
            />
          </div>
        </div>

        {profileMsg && (
          <p
            className={`mt-4 text-sm font-medium ${
              profileMsg.ok ? "text-qcm-teal" : "text-destructive"
            }`}
          >
            <T>{profileMsg.text}</T>
          </p>
        )}

        <button
          onClick={saveProfile}
          disabled={savingProfile}
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60"
        >
          <Check className="size-4" /> {savingProfile ? <T>{"Saving…"}</T> : <T>{"Save profile"}</T>}
        </button>
      </section>

      {/* Account info (read-only) */}
      <section className="rounded-xl border border-qcm-line bg-card p-6 dark:border-white/10">
        <h2 className="text-lg font-semibold text-foreground"><T>Account</T></h2>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-qcm-muted dark:text-foreground/60"><T>Email</T></dt>
            <dd className="text-foreground"><T>{email}</T></dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-qcm-muted dark:text-foreground/60"><T>Role</T></dt>
            <dd className="capitalize text-foreground"><T>{role.replace("_", " ")}</T></dd>
          </div>
        </dl>
      </section>

      {/* Password */}
      <section className="rounded-xl border border-qcm-line bg-card p-6 dark:border-white/10">
        <h2 className="text-lg font-semibold text-foreground"><T>Change password</T></h2>
        <div className="mt-5 space-y-4">
          <div>
            <label className="text-sm font-medium text-foreground"><T>Current password</T></label>
            <input
              type="password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              className={inputClass}
              placeholder="••••••••"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-foreground"><T>New password</T></label>
            <input
              type="password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              className={inputClass}
              placeholder={tUi("At least 8 characters")}
            />
          </div>
          <div>
            <label className="text-sm font-medium text-foreground"><T>Confirm new password</T></label>
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className={inputClass}
              placeholder={tUi("Repeat new password")}
            />
          </div>
        </div>

        {pwMsg && (
          <p
            className={`mt-4 text-sm font-medium ${
              pwMsg.ok ? "text-qcm-teal" : "text-destructive"
            }`}
          >
            <T>{pwMsg.text}</T>
          </p>
        )}

        <button
          onClick={savePassword}
          disabled={savingPw || !current || !next}
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-qcm-blue px-5 py-2.5 text-sm font-semibold text-white hover:bg-qcm-blue/90 disabled:opacity-60"
        >
          <Check className="size-4" /> {savingPw ? <T>{"Updating…"}</T> : <T>{"Update password"}</T>}
        </button>
      </section>
    </div>
  );
}
