import type { Branch, BranchFields } from '@abasto/store-contracts';

export type BranchPhoto = { uri: string; name: string; type: string };

export type BranchWriter = {
  create(fields: BranchFields): Promise<Branch>;
  update(branchId: string, fields: BranchFields): Promise<Branch>;
  uploadPhoto(branchId: string, photo: BranchPhoto): Promise<Branch>;
};

export type SaveBranchInput = { branchId: string | null; fields: BranchFields; photo: BranchPhoto | null };

export type SaveBranchResult = { branch: Branch } & ({ photoFailed: false } | { photoFailed: true; photoError: unknown });

/**
 * Saves the data, then the photo. A failed photo is reported with the saved branch instead of thrown,
 * so the caller keeps its id and a retry updates it rather than creating another one.
 */
export async function saveBranch(api: BranchWriter, { branchId, fields, photo }: SaveBranchInput): Promise<SaveBranchResult> {
  const branch = branchId ? await api.update(branchId, fields) : await api.create(fields);
  if (!photo) return { branch, photoFailed: false };
  try {
    return { branch: await api.uploadPhoto(branch.id, photo), photoFailed: false };
  } catch (photoError) {
    return { branch, photoFailed: true, photoError };
  }
}
