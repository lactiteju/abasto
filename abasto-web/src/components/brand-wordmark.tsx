import { BrandMark } from '#/components/brand-mark'
import { cn } from '#/lib/utils/cn'

/** The Tejulacteos logo: symbol plus "tejulacteos." wordmark; the text color comes from the caller. */
export function BrandWordmark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'flex items-center gap-2.5 text-[22px] font-[750] tracking-[-1.1px] whitespace-nowrap',
        className,
      )}
    >
      <BrandMark className="size-8 shrink-0" />
      <span>
        tejulacteos<span className="text-primary">.</span>
      </span>
    </span>
  )
}
