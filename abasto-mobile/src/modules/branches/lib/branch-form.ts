import { branchFieldsSchema, branchPhotoMaxBytes, type BranchFields, type MapPoint } from '@abasto/store-contracts';

export type BranchFormValues = { name: string; address: string; hours: string; point: MapPoint | null };

const tooLong: Record<string, string> = {
  name: 'El nombre no puede pasar de 120 caracteres.',
  address: 'La dirección no puede pasar de 300 caracteres.',
  hours: 'El horario no puede pasar de 120 caracteres.',
};
const invalid: Record<string, string> = {
  name: 'Escribe un nombre de al menos 2 letras.',
  address: 'Escribe la dirección (al menos 5 caracteres).',
};

/** The fields ready to send, or the first problem in the customer's words. */
export function validateBranch(values: BranchFormValues): { fields: BranchFields; problem: null } | { fields: null; problem: string } {
  const parsed = branchFieldsSchema.safeParse(values);
  if (parsed.success) return { fields: parsed.data, problem: null };
  const issue = parsed.error.issues[0];
  const messages = issue?.code === 'too_big' ? tooLong : invalid;
  return { fields: null, problem: messages[String(issue?.path[0])] ?? 'Revisa los datos e intenta de nuevo.' };
}

export const photoProblem = (bytes?: number) =>
  bytes !== undefined && bytes > branchPhotoMaxBytes ? `La foto pesa más de ${branchPhotoMaxBytes / 1024 / 1024} MB. Elige otra.` : null;
