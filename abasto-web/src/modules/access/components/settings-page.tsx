import { PageHeading } from '#/components/page-heading'
import { BusinessSection } from '#/modules/business/components/business-section'
import { NewUserDialog } from '#/modules/access/components/new-user-dialog'
import { UsersSection } from '#/modules/access/components/users-section'
import { DeliverySettings } from '#/modules/deliveries/components/delivery-settings'
import type { DeliveryAdmin } from '#/modules/deliveries/services/delivery-settings'
import { ReservationSetting } from '#/modules/counter/components/reservation-setting'
import type { ManagedUser } from '#/modules/access/services/access'
import type { Warehouse } from '#/modules/warehouses/services/warehouses'

type SettingsPageProps = {
  users: Array<ManagedUser>
  warehouses: Array<Warehouse>
  reservationHours: number
  delivery: DeliveryAdmin
}

/** Owner-only; the route redirects everyone else before this renders. */
export function SettingsPage({
  users,
  warehouses,
  reservationHours,
  delivery,
}: SettingsPageProps) {
  return (
    <div className="max-w-[1200px]">
      <PageHeading
        title="Configuración"
        description="Los datos del negocio, cómo se venden los pedidos y quién opera cada almacén."
      />
      <div className="mb-8 grid gap-5 lg:grid-cols-2">
        <BusinessSection />
        <section aria-labelledby="sales-heading">
          <h2 id="sales-heading" className="mb-3 text-xl font-[650]">
            Ventas
          </h2>
          <ReservationSetting key={reservationHours} hours={reservationHours} />
        </section>
      </div>
      <section aria-labelledby="delivery-heading" className="mb-8">
        <h2 id="delivery-heading" className="mb-3 text-xl font-[650]">
          Reparto a domicilio
        </h2>
        <DeliverySettings admin={delivery} />
      </section>
      <UsersSection
        users={users}
        warehouses={warehouses}
        action={<NewUserDialog />}
      />
    </div>
  )
}
