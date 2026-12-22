import type { Branch, MapPoint } from '@abasto/store-contracts';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { errorMessage } from '@/lib/api/client';
import { goBack } from '@/lib/navigation';
import { photoProblem, validateBranch } from '../lib/branch-form';
import type { BranchPhoto } from '../lib/save-branch';
import { useDeleteBranch, useSaveBranch } from './use-branches';

/** State and actions of `/sucursal`, for a new branch (`null`) or an existing one. */
export function useBranchForm(branch: Branch | null) {
  const [savedId, setSavedId] = useState(branch?.id ?? null);
  const [name, setName] = useState(branch?.name ?? '');
  const [address, setAddress] = useState(branch?.address ?? '');
  const [hours, setHours] = useState(branch?.hours ?? '');
  const [point, setPoint] = useState<MapPoint | null>(branch?.point ?? null);
  const [photo, setPhoto] = useState<BranchPhoto | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const saveMutation = useSaveBranch();
  const removeMutation = useDeleteBranch();
  const busy = saveMutation.isPending || removeMutation.isPending;

  async function pickPhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    const asset = result.assets?.[0];
    if (!asset) return;
    const tooBig = photoProblem(asset.fileSize);
    setProblem(tooBig);
    if (tooBig) return;
    const type = asset.mimeType ?? 'image/jpeg';
    setPhoto({ uri: asset.uri, type, name: asset.fileName ?? `sucursal.${type.split('/')[1] ?? 'jpg'}` });
  }

  async function save() {
    if (busy) return;
    const checked = validateBranch({ name, address, hours, point });
    setProblem(checked.problem);
    if (!checked.fields) return;
    try {
      const result = await saveMutation.mutateAsync({ branchId: savedId, fields: checked.fields, photo });
      setSavedId(result.branch.id);
      if (!result.photoFailed) return goBack('/cuenta');
      setProblem(`Guardamos los datos, pero no la foto. ${errorMessage(result.photoError)} Toca «Guardar» para reintentar.`);
    } catch (error) {
      setProblem(errorMessage(error));
    }
  }

  async function remove() {
    if (busy || !savedId) return;
    setProblem(null);
    try {
      await removeMutation.mutateAsync(savedId);
      goBack('/cuenta');
    } catch (error) {
      setProblem(errorMessage(error));
    }
  }

  return {
    savedId, name, setName, address, setAddress, hours, setHours, point, setPoint,
    photo, pickPhoto, photoUrl: photo?.uri ?? branch?.photoUrl ?? null,
    problem, save, remove, saving: saveMutation.isPending, removing: removeMutation.isPending,
  };
}
