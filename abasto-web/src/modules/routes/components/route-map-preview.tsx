import { lazy, Suspense } from 'react'

import { useMountedAfterHydration } from '#/components/layout/use-mounted-after-hydration'
import { cn } from '#/lib/utils/cn'

const RouteMap = lazy(() =>
  import('#/modules/routes/components/route-map').then((module) => ({
    default: module.RouteMap,
  })),
)

type RouteMapPreviewProps = {
  /** Warehouse coordinates: where the round trip starts and ends. */
  origin: { latitude: number; longitude: number }
  points: ReadonlyArray<{ latitude: number; longitude: number; label: string }>
  /** Stored GeoJSON LineString (`route.geometry`), or null when not computed. */
  geometry: { coordinates: number[][] } | null
  className?: string
}

export function MapPlaceholder({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'h-[360px] w-full animate-pulse rounded-[12px] border border-[#eee7e0] bg-[#f6efe6]',
        className,
      )}
    />
  )
}

/** Read-only map of a route (warehouse, numbered points and stored path). */
export function RouteMapPreview({
  origin,
  points,
  geometry,
  className,
}: RouteMapPreviewProps) {
  const browser = useMountedAfterHydration()
  if (!browser) return <MapPlaceholder className={className} />
  return (
    <Suspense fallback={<MapPlaceholder className={className} />}>
      <RouteMap
        origin={origin}
        points={points}
        path={geometry?.coordinates ?? null}
        className={className}
      />
    </Suspense>
  )
}
