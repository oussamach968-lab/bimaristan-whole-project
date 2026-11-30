/**
 * Ready-made profile pictures (public/avatars/*.svg). A student picks one the
 * first time they open the app, and can change it in Settings, or paste their
 * own photo link instead.
 */
export const PRESET_AVATARS = [
  { id: "avatar-01", name: "Heart", src: "/avatars/avatar-01.svg" },
  { id: "avatar-02", name: "Stethoscope", src: "/avatars/avatar-02.svg" },
  { id: "avatar-03", name: "Medical cross", src: "/avatars/avatar-03.svg" },
  { id: "avatar-04", name: "Capsule", src: "/avatars/avatar-04.svg" },
  { id: "avatar-05", name: "Tooth", src: "/avatars/avatar-05.svg" },
  { id: "avatar-06", name: "DNA", src: "/avatars/avatar-06.svg" },
  { id: "avatar-07", name: "Brain", src: "/avatars/avatar-07.svg" },
  { id: "avatar-08", name: "Eye", src: "/avatars/avatar-08.svg" },
  { id: "avatar-09", name: "Bone", src: "/avatars/avatar-09.svg" },
  { id: "avatar-10", name: "Flask", src: "/avatars/avatar-10.svg" },
  { id: "avatar-11", name: "Syringe", src: "/avatars/avatar-11.svg" },
  { id: "avatar-12", name: "Microscope", src: "/avatars/avatar-12.svg" },
] as const;

export type PresetAvatar = (typeof PRESET_AVATARS)[number];

/** Only these exact paths are accepted as a built-in avatar. */
export const PRESET_AVATAR_PATHS: readonly string[] = PRESET_AVATARS.map((a) => a.src);

export function isPresetAvatar(v: string | null | undefined): boolean {
  return !!v && PRESET_AVATAR_PATHS.includes(v);
}

/** The same preset for the same person every time (used when they say "pick one for me"). */
export function presetFor(seed: string): PresetAvatar {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return PRESET_AVATARS[h % PRESET_AVATARS.length];
}
