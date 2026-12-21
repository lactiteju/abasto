import { useRouter } from '@tanstack/react-router'
import { ImageIcon } from 'lucide-react'
import { useRef, useState } from 'react'

import { Button } from '#/components/ui/button'
import { messageOf } from '#/hooks/use-action-runner'
import {
  deleteProductImage,
  uploadProductImage,
} from '#/modules/catalog/lib/product-image-client'

type ProductPhotoFieldProps = {
  /** Undefined while creating: the photo needs a saved product. */
  productId?: string
  imageUrl: string
  /** Called with the new URL ('' once removed) so the draft stays in sync. */
  onChange: (imageUrl: string) => void
}

/** Uploads, replaces or removes the product photo; each action saves at once. */
export function ProductPhotoField({
  productId,
  imageUrl,
  onChange,
}: ProductPhotoFieldProps) {
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  async function run(action: () => ReturnType<typeof uploadProductImage>) {
    setBusy(true)
    setFailure(null)
    try {
      const product = await action()
      onChange(product.imageUrl ?? '')
      await router.invalidate()
    } catch (error) {
      setFailure(messageOf(error))
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <div className="grid gap-2 md:col-span-2">
      <span className="text-[13px] font-medium text-[#513f45]">
        Foto del producto
      </span>
      <div className="flex items-center gap-3">
        <div className="flex size-[72px] shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#e8e1e3] bg-[#f9f7f4] text-[#927981]">
          {imageUrl ? (
            <img src={imageUrl} alt="" className="size-full object-cover" />
          ) : (
            <ImageIcon className="size-6" aria-hidden />
          )}
        </div>
        {productId ? (
          <div className="flex flex-wrap gap-2">
            <input
              ref={input}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="Archivo de la foto"
              className="sr-only"
              tabIndex={-1}
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void run(() => uploadProductImage(productId, file))
              }}
            />
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              {busy ? 'Subiendo…' : imageUrl ? 'Cambiar foto' : 'Subir foto'}
            </Button>
            {imageUrl && (
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => void run(() => deleteProductImage(productId))}
              >
                Quitar foto
              </Button>
            )}
          </div>
        ) : (
          <p className="text-xs leading-[1.6] text-[#9d8c92]">
            Guarda el producto para subir su foto.
          </p>
        )}
      </div>
      <p className="text-xs leading-[1.6] text-[#9d8c92]">
        JPG, PNG o WebP de hasta 5 MB.
      </p>
      {failure && (
        <p role="alert" className="text-sm text-destructive">
          {failure}
        </p>
      )}
    </div>
  )
}
