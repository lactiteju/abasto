import { useState } from 'react'

import { cn } from '#/lib/utils/cn'
import { formatCents } from '#/modules/pricing/lib/money'
import { AvailabilityTag } from '#/modules/store/components/availability-tag'
import { QuantityStepper } from '#/modules/store/components/quantity-stepper'
import { piecesIn, pricePerPiece } from '#/modules/store/lib/catalog-filter'
import { quantityIn } from '#/modules/store/lib/pick-list'
import { canAddToCart } from '#/modules/store/lib/store-labels'
import type { CartLine } from '#/modules/store/lib/cart'
import type {
  StorePresentation,
  StoreProduct,
} from '#/modules/store/services/storefront'

type ProductCardProps = {
  product: StoreProduct
  lines: Array<CartLine>
  /** Sets the cart quantity of a presentation; zero removes the line. */
  onSet: (presentationId: string, quantity: number) => void
}

/** Square photo; external URLs break, so it falls back to a plum monogram. */
function ProductPhoto({
  product,
  soldOut,
}: {
  product: StoreProduct
  soldOut: boolean
}) {
  // Remembered per URL, so a corrected photo gets a fresh try.
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const badge = soldOut ? (
    <span className="st-soldout-badge">Agotado</span>
  ) : null
  if (product.imageUrl && failedUrl !== product.imageUrl) {
    return (
      <div className="st-photo">
        <img
          ref={(img) => {
            // The server-rendered image can fail before React attaches onError.
            if (img?.complete && img.naturalWidth === 0) {
              setFailedUrl(product.imageUrl)
            }
          }}
          src={product.imageUrl}
          alt=""
          loading="lazy"
          onError={() => setFailedUrl(product.imageUrl)}
        />
        {badge}
      </div>
    )
  }
  return (
    <div className="st-photo st-photo--empty" aria-hidden={!soldOut}>
      {product.name.charAt(0).toUpperCase()}
      {badge}
    </div>
  )
}

const chosenFirst = (product: StoreProduct) =>
  product.presentations.find(
    (entry) => entry.isDefault && canAddToCart(entry.availability),
  ) ??
  product.presentations.find((entry) => canAddToCart(entry.availability)) ??
  product.presentations[0]

const segmentLabel = (product: StoreProduct, entry: StorePresentation) => {
  const pieces = piecesIn(product, entry)
  return pieces ? `${entry.name} ×${pieces}` : entry.name
}

/** One product: photo first, one chosen presentation, one action. */
export function ProductCard({ product, lines, onSet }: ProductCardProps) {
  const [pickedId, setPickedId] = useState<string | null>(null)
  const soldOut = product.presentations.every(
    (entry) => !canAddToCart(entry.availability),
  )
  const current =
    product.presentations.find((entry) => entry.id === pickedId) ??
    chosenFirst(product)
  const multiple = product.presentations.length > 1
  const available = canAddToCart(current.availability)
  const quantity = quantityIn(lines, current.id)
  const label = `${product.name}, ${current.name}`
  const perPiece = pricePerPiece(product, current)

  return (
    <article
      aria-label={product.name}
      className="st-product"
      data-out={soldOut ? '' : undefined}
    >
      <ProductPhoto product={product} soldOut={soldOut} />
      <div className="flex flex-1 flex-col gap-2.5 p-3">
        <div>
          <h3 className="line-clamp-2 h-10 text-[15px] leading-5 font-semibold">
            {product.name}
          </h3>
          <p className="mt-0.5 truncate text-[13px] text-st-muted">
            {product.brand || 'Sin marca'}
          </p>
        </div>

        <div className="mt-auto grid gap-2.5">
          <div className="min-h-[46px]">
            {multiple ? (
              <div
                role="group"
                aria-label={`Presentación: ${product.name}`}
                className="st-seg"
              >
                {product.presentations.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    aria-pressed={entry.id === current.id}
                    onClick={() => setPickedId(entry.id)}
                  >
                    {segmentLabel(product, entry)}
                    {quantityIn(lines, entry.id) > 0 ? (
                      <>
                        <span
                          aria-hidden
                          className="ml-1 inline-block size-1.5 shrink-0 rounded-full bg-st-brand align-middle"
                        />
                        <span className="sr-only">
                          , {quantityIn(lines, entry.id)} en tu pedido
                        </span>
                      </>
                    ) : null}
                  </button>
                ))}
              </div>
            ) : (
              <p className="pt-2.5 text-[13.5px] font-semibold text-st-ink-soft">
                {segmentLabel(product, current)}
              </p>
            )}
          </div>

          <div>
            <p
              className={cn(
                'st-num text-[20px] leading-none',
                available ? 'text-st-plum-ink' : 'text-st-muted',
              )}
            >
              {formatCents(current.priceCents)}
            </p>
            <p className="mt-1 min-h-[18px] text-[13px] text-st-muted">
              {perPiece === null ? null : (
                <span className="st-num font-medium">
                  {formatCents(perPiece)}/pza
                </span>
              )}
            </p>
          </div>

          <div className="min-h-6">
            {soldOut ? null : current.availability === 'Disponible' ? (
              <span className="text-[13px] font-semibold text-st-ok">
                Disponible
              </span>
            ) : (
              <AvailabilityTag availability={current.availability} />
            )}
          </div>

          {!available ? (
            <button type="button" className="st-add-btn" disabled>
              Agotado
            </button>
          ) : quantity === 0 ? (
            <button
              type="button"
              className="st-add-btn"
              aria-label={`Agregar al pedido: ${label}`}
              onClick={() => onSet(current.id, 1)}
            >
              Agregar
            </button>
          ) : (
            <QuantityStepper
              value={quantity}
              min={0}
              label={label}
              className="w-full"
              fill
              onChange={(next) => onSet(current.id, next)}
            />
          )}
        </div>
      </div>
    </article>
  )
}
