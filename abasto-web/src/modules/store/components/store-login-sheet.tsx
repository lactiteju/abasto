import { XIcon } from 'lucide-react'

import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '#/components/ui/sheet'
import { useIsMobile } from '#/hooks/use-mobile'
import { StoreLoginForm } from '#/modules/store/components/store-login-form'

type StoreLoginSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSignedIn: () => void
}

/**
 * Compact login opened from any store page, so the customer keeps their
 * place and cart: a bottom sheet on phones, a side panel on larger screens.
 */
export function StoreLoginSheet({
  open,
  onOpenChange,
  onSignedIn,
}: StoreLoginSheetProps) {
  const isMobile = useIsMobile()

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={isMobile ? 'bottom' : 'right'}
        dismissOnOutside
        // Keyboard opening lands on the username field; touch keeps the keyboard
        // closed by focusing the sheet itself (ui-sdk default for touch).
        initialFocus='input[name="identifier"]'
        showCloseButton={false}
        className="store gap-0 border-st-line bg-st-card p-0 text-st-ink shadow-none data-[side=bottom]:max-h-[92dvh] data-[side=bottom]:overflow-y-auto data-[side=bottom]:rounded-t-[20px] data-[side=right]:w-full data-[side=right]:sm:max-w-[24rem]"
        aria-describedby="store-login-description"
      >
        <SheetHeader className="flex-row items-start justify-between gap-3 bg-st-plum-tint p-5">
          <div className="min-w-0">
            <SheetTitle className="text-[22px] leading-tight font-bold text-st-plum-ink">
              Entra para apartar
            </SheetTitle>
            <SheetDescription
              id="store-login-description"
              className="mt-1 text-[14px] leading-snug text-st-muted"
            >
              Tu cuenta te la da el almacén; aquí no hay registro.
            </SheetDescription>
          </div>
          <SheetClose
            className="grid size-11 shrink-0 place-items-center rounded-[10px] border border-st-line-strong text-st-ink-soft hover:bg-st-sunk"
            aria-label="Cerrar"
          >
            <XIcon className="size-5" strokeWidth={2} aria-hidden />
          </SheetClose>
        </SheetHeader>
        <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {open ? <StoreLoginForm onSignedIn={onSignedIn} /> : null}
        </div>
      </SheetContent>
    </Sheet>
  )
}
