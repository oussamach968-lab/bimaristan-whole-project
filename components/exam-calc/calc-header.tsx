import Link from "next/link";

import { ThemeToggle } from "@/components/shared/theme-toggle";
import { UiLangSwitch } from "@/components/i18n/ui-lang-switch";
import { T } from "@/components/i18n/lang-provider";
import { TopAdStrip } from "@/components/ads/top-ad-strip";

/** Small header for the public exam calculator pages (no account needed). */
export function CalcHeader({ showAd = true }: { showAd?: boolean } = {}) {
  return (
    <header className="hairline sticky top-0 z-40 border-b bg-surface/90 backdrop-blur-sm dark:bg-background/90">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-2 px-4 sm:px-6">
        <Link href="/" className="text-2xl font-extrabold leading-none text-ink dark:text-foreground">
          <T>Bimaristan</T>
        </Link>
        <div className="flex items-center gap-1.5">
          <UiLangSwitch />
          <ThemeToggle />
          <Link href="/dashboard" className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white dark:bg-white dark:text-black">
            <T>Login</T>
          </Link>
        </div>
      </div>
      {/* advertiser strip, attached under the bar */}
      {showAd && <TopAdStrip placement="exam_calculator" />}
    </header>
  );
}
