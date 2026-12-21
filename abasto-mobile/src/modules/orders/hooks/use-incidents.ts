import { incidentSchema, incidentsSchema, type Incident, type IncidentFields } from '@abasto/store-contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Platform } from 'react-native';
import { apiRequest } from '@/lib/api/client';
import { useAppConfig } from '@/hooks/use-app-config';
import { useSession } from '@/modules/auth/hooks/use-session';

export const incidentsKey = ['incidents'] as const;

export type IncidentPhoto = { uri: string; name: string; type: string };

/** Builds the multipart body; the web needs a real Blob, native takes `{ uri, name, type }`. */
async function toFormData(fields: IncidentFields, photo: IncidentPhoto) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, String(value));
  if (Platform.OS === 'web') form.append('photo', await (await fetch(photo.uri)).blob(), photo.name);
  else form.append('photo', { uri: photo.uri, name: photo.name, type: photo.type } as unknown as Blob);
  return form;
}

/** `GET incidents`: the customer's own incidents, newest first (only when the feature is on). */
export function useIncidents() {
  const { isSignedIn } = useSession();
  const { features } = useAppConfig();
  return useQuery({ queryKey: incidentsKey, queryFn: () => apiRequest('incidents', incidentsSchema), enabled: isSignedIn && features.incidents });
}

/** `POST orders/:id/incidents` (multipart with the evidence photo). */
export function useReportIncident() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ orderId, fields, photo }: { orderId: string; fields: IncidentFields; photo: IncidentPhoto }) =>
      apiRequest(`orders/${encodeURIComponent(orderId)}/incidents`, incidentSchema, { method: 'POST', body: await toFormData(fields, photo) }),
    onSuccess: (created: Incident) => {
      queryClient.setQueryData<Incident[]>(incidentsKey, current => [created, ...(current ?? [])]);
      void queryClient.invalidateQueries({ queryKey: incidentsKey });
    },
  });
}
