import { Star, StarHalf } from "lucide-react";

import { cn } from "@/lib/utils";

/** Renders filled / half / empty stars for a 0–5 rating. */
export function StarRating({
  rating,
  className,
  size = 16,
}: {
  rating: number;
  className?: string;
  size?: number;
}) {
  const stars = Array.from({ length: 5 }, (_, i) => {
    const filled = i + 1 <= Math.floor(rating);
    const half = !filled && i < rating;
    return { filled, half };
  });

  return (
    <span className={cn("flex items-center", className)} aria-label={`${rating} out of 5`}>
      {stars.map((s, i) =>
        s.half ? (
          <StarHalf
            key={i}
            style={{ width: size, height: size }}
            className="fill-[#f5a623] text-[#f5a623]"
            aria-hidden
          />
        ) : (
          <Star
            key={i}
            style={{ width: size, height: size }}
            className={cn(
              s.filled ? "fill-[#f5a623] text-[#f5a623]" : "fill-qcm-line text-qcm-line"
            )}
            aria-hidden
          />
        )
      )}
    </span>
  );
}
