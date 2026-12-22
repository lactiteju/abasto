import { branchesSchema, branchSchema, okSchema } from '@abasto/store-contracts';
import { Platform } from 'react-native';
import { apiRequest } from '@/lib/api/client';
import type { BranchPhoto, BranchWriter } from '../lib/save-branch';

const path = (branchId: string) => `branches/${encodeURIComponent(branchId)}`;

/** Builds the multipart body; the web needs a real Blob, native takes `{ uri, name, type }`. */
async function toFormData(photo: BranchPhoto) {
  const form = new FormData();
  if (Platform.OS === 'web') form.append('photo', await (await fetch(photo.uri)).blob(), photo.name);
  else form.append('photo', { uri: photo.uri, name: photo.name, type: photo.type } as unknown as Blob);
  return form;
}

export const listBranches = () => apiRequest('branches', branchesSchema);

export const deleteBranch = (branchId: string) => apiRequest(path(branchId), okSchema, { method: 'DELETE' });

export const branchWriter: BranchWriter = {
  create: fields => apiRequest('branches', branchSchema, { method: 'POST', body: fields }),
  update: (branchId, fields) => apiRequest(path(branchId), branchSchema, { method: 'POST', body: fields }),
  uploadPhoto: async (branchId, photo) => apiRequest(`${path(branchId)}/photo`, branchSchema, { method: 'POST', body: await toFormData(photo) }),
};
