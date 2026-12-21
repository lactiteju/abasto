import { registrationSchema, warehousesSchema, type Registration, type RegistrationFields } from '@abasto/store-contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Platform } from 'react-native';
import { apiRequest } from '@/lib/api/client';
import { mmkv } from '@/lib/storage';

const storedKey = 'registration-id';

export type FacadePhoto = { uri: string; name: string; type: string };

/** Builds the multipart body; the web needs a real Blob, native takes `{ uri, name, type }`. */
async function toFormData(fields: RegistrationFields, photo: FacadePhoto) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) if (value !== undefined) form.append(key, value);
  if (Platform.OS === 'web') form.append('photo', await (await fetch(photo.uri)).blob(), photo.name);
  else form.append('photo', { uri: photo.uri, name: photo.name, type: photo.type } as unknown as Blob);
  return form;
}

/** Warehouses a business can choose (public). */
export function useRegistrationWarehouses() {
  return useQuery({ queryKey: ['registration-warehouses'], queryFn: () => apiRequest('registrations/warehouses', warehousesSchema) });
}

/** The request this device sent, kept by its unguessable id; status is re-read from the server. */
export function useMyRegistration() {
  const queryClient = useQueryClient();
  const [id, setId] = useState<string | null>(() => mmkv.getString(storedKey) ?? null);
  const status = useQuery({
    queryKey: ['registration', id],
    queryFn: () => apiRequest(`registrations/${id}`, registrationSchema),
    enabled: id !== null,
    refetchOnMount: 'always',
    retry: false,
  });
  const submit = useMutation({
    mutationFn: async ({ fields, photo }: { fields: RegistrationFields; photo: FacadePhoto }) =>
      apiRequest('registrations', registrationSchema, { method: 'POST', body: await toFormData(fields, photo) }),
    onSuccess: (created: Registration) => {
      mmkv.set(storedKey, created.id);
      queryClient.setQueryData(['registration', created.id], created);
      setId(created.id);
    },
  });
  /** Forget a finished request (e.g. a rejected one) to send a new one. */
  const forget = () => {
    mmkv.remove(storedKey);
    setId(null);
  };
  return { id, status, submit, forget };
}
