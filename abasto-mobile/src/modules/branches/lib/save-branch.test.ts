import type { Branch, BranchFields } from '@abasto/store-contracts';
import { saveBranch, type BranchWriter } from './save-branch';

const fields: BranchFields = { name: 'Centro', address: 'Av. Juárez 10', hours: '', point: null };
const branch: Branch = { id: 'b1', ...fields, photoUrl: null, nearestWarehouse: null };
const photo = { uri: 'file://a.jpg', name: 'a.jpg', type: 'image/jpeg' };

function writer() {
  return {
    create: jest.fn(async () => branch),
    update: jest.fn(async () => branch),
    uploadPhoto: jest.fn(async () => ({ ...branch, photoUrl: 'https://photo' })),
  } satisfies BranchWriter;
}

describe('saveBranch', () => {
  it('creates without a photo', async () => {
    const api = writer();
    await expect(saveBranch(api, { branchId: null, fields, photo: null })).resolves.toEqual({ branch, photoFailed: false });
    expect(api.create).toHaveBeenCalledWith(fields);
    expect(api.uploadPhoto).not.toHaveBeenCalled();
  });

  it('updates an existing branch and uploads its photo', async () => {
    const api = writer();
    const result = await saveBranch(api, { branchId: 'b1', fields, photo });
    expect(api.create).not.toHaveBeenCalled();
    expect(api.update).toHaveBeenCalledWith('b1', fields);
    expect(api.uploadPhoto).toHaveBeenCalledWith('b1', photo);
    expect(result.branch.photoUrl).toBe('https://photo');
  });

  it('never creates a second branch when the photo is retried', async () => {
    const api = writer();
    const failure = new Error('no network');
    api.uploadPhoto.mockRejectedValueOnce(failure);
    const first = await saveBranch(api, { branchId: null, fields, photo });
    expect(first).toEqual({ branch, photoFailed: true, photoError: failure });
    const second = await saveBranch(api, { branchId: first.branch.id, fields, photo });
    expect(second.photoFailed).toBe(false);
    expect(api.create).toHaveBeenCalledTimes(1);
    expect(api.update).toHaveBeenCalledTimes(1);
    expect(api.uploadPhoto).toHaveBeenCalledTimes(2);
  });

  it('uploads nothing when the data cannot be saved', async () => {
    const api = writer();
    api.create.mockRejectedValueOnce(new Error('409'));
    await expect(saveBranch(api, { branchId: null, fields, photo })).rejects.toThrow('409');
    expect(api.uploadPhoto).not.toHaveBeenCalled();
  });
});
