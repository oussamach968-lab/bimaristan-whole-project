import { richToHtml } from "@/lib/rich-text";
import { cn } from "@/lib/utils";

/** Shows student-written formatted text (or old plain text) safely. */
export function RichText({
  value,
  className,
  as: Tag = "div",
}: {
  value: string | null | undefined;
  className?: string;
  as?: "div" | "span";
}) {
  return <Tag className={cn("rich-content", className)} dangerouslySetInnerHTML={{ __html: richToHtml(value) }} />;
}
