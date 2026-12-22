import { useCustomerBranches } from '#/modules/customers/hooks/use-customers'

const message = 'text-[13px] text-[#91757e]'

/** The customer's branches, as the customer keeps them in the app. */
export function CustomerBranches({
  customerId,
  warehouseId,
}: {
  customerId: string
  warehouseId: string
}) {
  const { state, reload } = useCustomerBranches(customerId, warehouseId)

  if (state.status === 'loading') {
    return <p className={message}>Cargando sucursales…</p>
  }
  if (state.status === 'error') {
    return (
      <p className={message}>
        {state.message}{' '}
        <button
          type="button"
          className="font-[650] text-ink-link hover:underline"
          onClick={() => void reload()}
        >
          Reintentar
        </button>
      </p>
    )
  }
  if (state.branches.length === 0) {
    return <p className={message}>Sin sucursales registradas.</p>
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {state.branches.map((branch) => (
        <li
          key={branch.id}
          className="overflow-hidden rounded-[10px] bg-[#fbf9f6] text-[13px] leading-[1.6] text-[#8d6f79]"
        >
          {branch.photoUrl && (
            <img
              src={branch.photoUrl}
              alt={`Exterior de ${branch.name}`}
              className="h-32 w-full object-cover"
            />
          )}
          <div className="px-[18px] py-3">
            <p className="font-[650] text-[#503f45]">{branch.name}</p>
            <p>{branch.address}</p>
            {branch.hours && <p>{branch.hours}</p>}
            {branch.point && (
              <a
                href={`https://www.openstreetmap.org/?mlat=${branch.point.lat}&mlon=${branch.point.lng}#map=17/${branch.point.lat}/${branch.point.lng}`}
                target="_blank"
                rel="noreferrer"
                className="font-[650] text-ink-link hover:underline"
              >
                Ver en el mapa
              </a>
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}
