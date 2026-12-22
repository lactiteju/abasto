/** Incident report wording that depends on how the order reached the customer. */
export const incidentCopy = (delivery: boolean) =>
  delivery
    ? { sameDay: 'Reporta el mismo día de tu entrega.', registered: 'Entrega registrada con éxito', when: 'Entregado', received: 'que recibiste' }
    : { sameDay: 'Reporta el mismo día de tu recolección.', registered: 'Recolección registrada con éxito', when: 'Recogido', received: 'que recogiste' };
