/// <reference types="jest" />
import { confirmationBadge, confirmationLead, deliveredStepDetail } from './order-labels';

describe('confirmation copy', () => {
  it('tells a delivery customer the order is brought, not collected', () => {
    expect(confirmationLead(true)).toContain('Te lo llevamos');
    expect(confirmationLead(true)).not.toContain('Recógelo');
    expect(confirmationBadge(true, 'Tejupilco')).toBe('Reparto desde Tejupilco');
  });
  it('keeps the pickup wording for pickup orders', () => {
    expect(confirmationLead(false)).toContain('Recógelo en el almacén');
    for (const delivery of [true, false]) expect(confirmationLead(delivery)).not.toMatch(/apart/i);
    expect(confirmationBadge(false, 'Tejupilco')).toBe('Te lo guardamos en Tejupilco');
  });
  it('switches the delivered step to past tense once delivered', () => {
    expect(deliveredStepDetail(false)).toBe('Pagas en efectivo al repartidor al recibir.');
    expect(deliveredStepDetail(true)).toContain('entregado');
  });
});
