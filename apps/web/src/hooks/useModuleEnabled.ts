import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../api/client.js';

export function useModuleEnabled(id: string): boolean {
  const query = useQuery({
    queryKey: ['modules'],
    queryFn: () => apiRequest<{ modules: { id: string }[] }>('/v1/modules'),
  });
  return Boolean(query.data?.modules.some((module) => module.id === id));
}
