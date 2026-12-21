/** Spanish copy of every push notification. Amounts: only the order total. */
import { formatCents } from '#/modules/inventory/lib/cents'

export const messages = {
  orderPlaced: (totalCents: number, expiresLabel: string | null) => ({
    title: 'Apartado confirmado',
    body: expiresLabel
      ? `Tu pedido por ${formatCents(totalCents)} está apartado hasta ${expiresLabel}.`
      : `Tu pedido por ${formatCents(totalCents)} quedó confirmado.`,
  }),
  orderExpiring: (hoursLeft: number) => ({
    title: 'Tu apartado está por vencer',
    body:
      hoursLeft <= 1
        ? 'Te queda menos de una hora para recoger tu pedido.'
        : `Te quedan unas ${hoursLeft} horas para recoger tu pedido.`,
  }),
  orderExpired: () => ({
    title: 'Apartado vencido',
    body: 'Tu pedido venció y se liberó el producto.',
  }),
  orderPickedUp: (totalCents: number) => ({
    title: 'Pedido recogido',
    body: `Registramos la entrega de tu pedido por ${formatCents(totalCents)}.`,
  }),
  orderDelivered: (totalCents: number) => ({
    title: 'Pedido entregado',
    body: `Tu pedido por ${formatCents(totalCents)} fue entregado.`,
  }),
  incidentResolved: () => ({
    title: 'Incidencia resuelta',
    body: 'El almacén atendió tu reporte. Revisa el resultado en tu pedido.',
  }),
  registrationApproved: () => ({
    title: 'Registro aprobado',
    body: 'Ya puedes iniciar sesión y hacer tus pedidos.',
  }),
}
