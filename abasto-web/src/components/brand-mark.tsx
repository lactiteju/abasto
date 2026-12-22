/**
 * The Tejulacteos symbol: a TL monogram where the brim of a calentano hat is the
 * bar of the T and a milk drop falls into the corner of the L. Decorative; the
 * wordmark next to it carries the name. Keep in sync with `public/favicon.svg`.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <rect width="64" height="64" rx="15" className="fill-primary" />
      <g className="fill-background">
        <path d="M20.5 21.5 22.8 9.4A3 3 0 0 1 25.8 7h12.4a3 3 0 0 1 3 2.4l2.3 12.1Z" />
        <path d="M6.5 17.5c1.5-1.5 3.5-1 4.5.5 1.5 2.5 4 3 8 3h26c4 0 6.5-.5 8-3 1-1.5 3-2 4.5-.5 1.3 1.3 1 3 0 4.5C54.5 26.5 50 28 44 28H20C14 28 9.5 26.5 6.5 22c-1-1.5-1.3-3.2 0-4.5Z" />
        <path d="M18 27h10.5v26a2 2 0 0 1-2 2H20a2 2 0 0 1-2-2Z" />
        <path d="M48 30c2.7 3.5 4.5 5.4 4.5 8.2a4.5 4.5 0 0 1-9 0c0-2.8 1.8-4.7 4.5-8.2Z" />
      </g>
      <path d="M21.55 16h20.9l.95 5H20.6Z" fill="#2a1c36" />
      <path
        d="M33.5 31.5H39a2 2 0 0 1 2 2V45h10.5a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-18a2 2 0 0 1-2-2V33.5a2 2 0 0 1 2-2Z"
        fill="#f7b9c9"
      />
    </svg>
  )
}
