import type { Branch } from '@abasto/store-contracts';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useSession } from '@/modules/auth/hooks/use-session';
import { saveBranch, type SaveBranchInput } from '../lib/save-branch';
import { branchWriter, deleteBranch, listBranches } from '../services/branches-api';

const branchesKey = ['branches'] as const;

/** `GET branches`; re-read on every visit so the form never replaces newer data with a stored copy. */
export function useBranches() {
  const { isSignedIn } = useSession();
  return useQuery({ queryKey: branchesKey, queryFn: listBranches, enabled: isSignedIn, refetchOnMount: 'always' });
}

async function updateList(queryClient: QueryClient, change: (current: Branch[]) => Branch[]) {
  // An answer already on its way would bring the list from before this change.
  await queryClient.cancelQueries({ queryKey: branchesKey });
  queryClient.setQueryData<Branch[]>(branchesKey, current => current && change(current));
  void queryClient.invalidateQueries({ queryKey: branchesKey });
}

const upsert = (saved: Branch) => (current: Branch[]) =>
  current.some(item => item.id === saved.id) ? current.map(item => (item.id === saved.id ? saved : item)) : [...current, saved];

export function useSaveBranch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveBranchInput) => saveBranch(branchWriter, input),
    onSuccess: ({ branch }) => updateList(queryClient, upsert(branch)),
  });
}

export function useDeleteBranch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteBranch,
    onSuccess: (_ok, branchId) => updateList(queryClient, current => current.filter(item => item.id !== branchId)),
  });
}
