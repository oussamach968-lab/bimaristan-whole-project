"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Award,
  Check,
  ChevronDown,
  ChevronRight,
  FileText,
  Infinity as InfinityIcon,
  PlayCircle,
  Star,
  Users,
  Video,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { StarRating } from "@/components/dashboard/courses/star-rating";
import {
  courseDetail,
  curriculum,
  studentReviews,
  type DetailSection,
} from "@/lib/course-detail-data";

import { T, useT } from "@/components/i18n/lang-provider";
const includeIcons = [Video, FileText, InfinityIcon, Award];

function PurchaseCard() {
  const tUi = useT();
  const p = courseDetail.purchase;
  return (
    <div className="overflow-hidden rounded-xl border border-qcm-line bg-card shadow-[0px_10px_15px_-3px_rgba(0,0,0,0.05),0px_4px_6px_-2px_rgba(0,0,0,0.05)] dark:border-white/10">
      {/* Preview */}
      <div className="relative aspect-[16/9] w-full">
        <Image
          src={p.poster}
          alt="Course preview"
          fill
          sizes="(max-width: 1024px) 100vw, 400px"
          className="object-cover"
        />
        <Link
          href="/dashboard/courses/preview"
          className="absolute inset-0 flex items-center justify-center bg-black/20 transition-colors hover:bg-black/30"
          aria-label={tUi("Preview this course")}
        >
          <span className="flex size-16 items-center justify-center rounded-full bg-white/90">
            <PlayCircle className="size-7 text-qcm-ink dark:text-foreground" strokeWidth={1.75} aria-hidden />
          </span>
        </Link>
        <span className="absolute inset-x-4 bottom-3 flex justify-center">
          <span className="rounded-full bg-card px-4 py-1.5 text-xs font-semibold text-qcm-ink shadow-sm dark:text-foreground">
            <T>Preview this course</T>
          </span>
        </span>
      </div>

      <div className="flex flex-col gap-6 p-6">
        {/* Price */}
        <div className="flex items-center gap-3">
          <span className="text-[32px] font-semibold tracking-tight text-foreground">
            <T>{p.price}</T>
          </span>
          <span className="text-base text-qcm-muted line-through dark:text-foreground/60">
            <T>{p.oldPrice}</T>
          </span>
          <span className="ml-auto rounded bg-[#ffdad6] px-2 py-0.5 text-xs font-semibold text-qcm-danger">
            <T>{p.discount}</T>
          </span>
        </div>

        {/* CTAs */}
        <div className="flex flex-col gap-4">
          <button
            type="button"
            className="w-full rounded-lg bg-qcm-blue py-4 text-xl font-semibold text-white transition-colors hover:bg-qcm-blue/90"
          >
            <T>Add to Cart</T>
          </button>
          <button
            type="button"
            className="w-full rounded-lg border border-qcm-blue py-4 text-xl font-semibold text-qcm-blue transition-colors hover:bg-qcm-blue/5"
          >
            <T>Buy Now</T>
          </button>
        </div>

        <p className="text-center text-sm text-qcm-muted dark:text-foreground/60">
          <T>30-Day Money-Back Guarantee</T>
        </p>

        {/* Includes */}
        <div className="flex flex-col gap-4 border-t border-qcm-line pt-6 dark:border-white/10">
          <h4 className="text-sm font-medium uppercase tracking-wide text-foreground">
            <T>This course includes:</T>
          </h4>
          <ul className="flex flex-col gap-2">
            {p.includes.map((item, i) => {
              const Icon = includeIcons[i] ?? Check;
              return (
                <li key={item} className="flex items-center gap-4">
                  <Icon className="size-5 shrink-0 text-qcm-muted dark:text-muted-foreground" strokeWidth={1.75} aria-hidden />
                  <span className="text-base text-qcm-muted dark:text-foreground/70">
                    <T>{item}</T>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}

function CurriculumSection({ section }: { section: DetailSection }) {
  const [open, setOpen] = useState(section.open ?? false);
  return (
    <div className="border-b border-qcm-line last:border-b-0 dark:border-white/10">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-4 p-6 text-left"
      >
        <div className="flex items-center gap-4">
          <ChevronDown
            className={cn("size-3 shrink-0 text-qcm-muted transition-transform dark:text-muted-foreground", open && "rotate-180")}
            strokeWidth={3}
            aria-hidden
          />
          <span className="text-xl font-semibold text-foreground"><T>{section.title}</T></span>
        </div>
        <span className="shrink-0 text-sm text-qcm-muted dark:text-foreground/60">
          <T>{section.meta}</T>
        </span>
      </button>

      {open && section.lectures.length > 0 && (
        <div className="flex flex-col gap-4 px-12 pb-6">
          {section.lectures.map((l) => (
            <div key={l.id} className="flex items-center justify-between gap-4 py-1">
              <div className="flex items-center gap-4">
                {l.type === "video" ? (
                  <PlayCircle className="size-4 shrink-0 text-qcm-muted dark:text-muted-foreground" strokeWidth={1.75} aria-hidden />
                ) : (
                  <FileText className="size-4 shrink-0 text-qcm-muted dark:text-muted-foreground" strokeWidth={1.75} aria-hidden />
                )}
                <span className="text-base text-qcm-ink dark:text-foreground"><T>{l.title}</T></span>
              </div>
              {l.preview ? (
                <span className="rounded bg-qcm-blue/10 px-2 py-0.5 text-xs font-semibold text-qcm-blue">
                  <T>Preview</T>
                </span>
              ) : (
                <span className="text-sm text-qcm-muted dark:text-foreground/60">
                  <T>{l.duration}</T>
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function CourseDetailView() {
  const tUi = useT();
  const c = courseDetail;
  return (
    <div className="font-inter">
      {/* Hero + purchase card */}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* Hero */}
        <div className="flex flex-col gap-4">
          <nav aria-label={tUi("Breadcrumb")} className="flex items-center gap-1 text-xs font-semibold">
            {c.breadcrumbs.map((b, i) => (
              <span key={b} className="flex items-center gap-1">
                <span
                  className={
                    i === c.breadcrumbs.length - 1
                      ? "text-qcm-blue"
                      : "text-qcm-muted dark:text-foreground/60"
                  }
                >
                  <T>{b}</T>
                </span>
                {i < c.breadcrumbs.length - 1 && (
                  <ChevronRight className="size-3 text-qcm-muted dark:text-muted-foreground" aria-hidden />
                )}
              </span>
            ))}
          </nav>

          <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
            <T>{c.title}</T>
          </h1>
          <p className="max-w-2xl text-lg text-qcm-muted dark:text-foreground/70">
            <T>{c.description}</T>
          </p>

          {/* Meta row */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xl font-semibold text-qcm-ink dark:text-foreground">
                {c.rating}
              </span>
              <StarRating rating={c.rating} size={18} />
              <span className="text-sm text-qcm-muted underline dark:text-foreground/70">
                (<T>{c.ratingCount}</T>)
              </span>
            </div>
            <span className="h-4 w-px bg-qcm-line" aria-hidden />
            <span className="flex items-center gap-1.5 text-sm text-qcm-muted dark:text-foreground/70">
              <Users className="size-4" strokeWidth={1.75} aria-hidden />
              <T>{c.students}</T>
            </span>
            <span className="h-4 w-px bg-qcm-line" aria-hidden />
            <span className="text-sm text-qcm-muted dark:text-foreground/70">
              <T>{c.updated}</T>
            </span>
          </div>

          {/* Instructor chip */}
          <div className="flex items-center gap-4 pt-4">
            <span className="relative size-12 overflow-hidden rounded-full border border-qcm-line bg-qcm-step dark:bg-white/10 dark:border-white/15">
              <Image
                src={c.instructor.avatar}
                alt={c.instructor.name}
                fill
                sizes="48px"
                className="object-cover"
              />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-qcm-muted dark:text-foreground/60">
                <T>Instructor</T>
              </p>
              <p className="text-xl font-semibold text-foreground"><T>{c.instructor.name}</T></p>
            </div>
          </div>
        </div>

        {/* Sticky purchase card */}
        <div className="lg:sticky lg:top-[71px] lg:self-start">
          <PurchaseCard />
        </div>
      </div>

      {/* Curriculum */}
      <section className="mt-16 flex flex-col gap-6 lg:max-w-[calc(100%-412px)]">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-[32px] font-semibold tracking-tight text-foreground">
            <T>Course Content</T>
          </h2>
          <span className="text-sm text-qcm-muted dark:text-foreground/70">
            <T>{c.curriculumMeta}</T>
          </span>
        </div>
        <div className="overflow-hidden rounded-xl border border-qcm-line bg-card dark:border-white/10">
          {curriculum.map((s) => (
            <CurriculumSection key={s.id} section={s} />
          ))}
        </div>
      </section>

      {/* Instructor bio */}
      <section className="mt-16 flex flex-col gap-6 lg:max-w-[calc(100%-412px)]">
        <h2 className="text-[32px] font-semibold tracking-tight text-foreground">
          <T>Your Instructor</T>
        </h2>
        <div className="flex flex-col gap-8 sm:flex-row">
          <div className="flex shrink-0 flex-col gap-4">
            <div className="relative size-48 overflow-hidden rounded-xl border border-qcm-line dark:border-white/15">
              <Image
                src={c.instructor.avatar}
                alt={c.instructor.name}
                fill
                sizes="192px"
                className="object-cover"
              />
            </div>
            <div className="flex flex-col gap-2 text-base text-qcm-muted dark:text-foreground/70">
              <span className="flex items-center gap-4">
                <Star className="size-5 text-qcm-muted dark:text-muted-foreground" strokeWidth={1.75} aria-hidden />
                <span className="font-bold"><T>{c.instructor.rating}</T></span>
              </span>
              <span className="flex items-center gap-4">
                <Award className="size-5" strokeWidth={1.75} aria-hidden />
                <T>{c.instructor.reviews}</T>
              </span>
              <span className="flex items-center gap-4">
                <Users className="size-5" strokeWidth={1.75} aria-hidden />
                <T>{c.instructor.studentCount}</T>
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <div>
              <h3 className="text-2xl font-semibold text-foreground">
                <T>{c.instructor.name}</T>
              </h3>
              <p className="mt-1 text-sm font-medium tracking-wide text-qcm-blue">
                <T>{c.instructor.title}</T>
              </p>
            </div>
            {c.instructor.bio.map((para, i) => (
              <p key={i} className="text-base text-qcm-muted dark:text-foreground/70">
                <T>{para}</T>
              </p>
            ))}
          </div>
        </div>
      </section>

      {/* Reviews */}
      <section className="mt-16 flex flex-col gap-6 lg:max-w-[calc(100%-412px)]">
        <h2 className="text-[32px] font-semibold tracking-tight text-foreground">
          <T>Student Reviews</T>
        </h2>
        <div className="grid gap-6 sm:grid-cols-2">
          {studentReviews.map((r) => (
            <article
              key={r.id}
              className="flex flex-col gap-4 rounded-xl border border-qcm-line bg-card p-[25px] dark:border-white/10"
            >
              <div className="flex items-center gap-4">
                <span
                  className="flex size-10 items-center justify-center rounded-full text-base font-bold"
                  style={{ backgroundColor: r.avatarBg, color: r.avatarText }}
                >
                  <T>{r.initials}</T>
                </span>
                <div>
                  <p className="text-sm font-medium tracking-wide text-foreground">
                    <T>{r.name}</T>
                  </p>
                  <StarRating rating={r.rating} size={12} className="mt-0.5" />
                </div>
              </div>
              <p className="text-base text-qcm-ink dark:text-foreground/80">{r.body}</p>
            </article>
          ))}
        </div>
        <button
          type="button"
          className="w-fit rounded-lg border border-qcm-blue px-6 py-4 text-sm font-medium text-qcm-blue transition-colors hover:bg-qcm-blue/5"
        >
          <T>Show all reviews</T>
        </button>
      </section>
    </div>
  );
}
