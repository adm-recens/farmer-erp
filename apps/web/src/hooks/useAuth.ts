import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../api/client.js';
export interface AuthMe { authenticated: boolean; pinRequired: boolean; }
export function useAuth() {
  const qc = useQueryClient();
  const me = useQuery({ queryKey: ['auth', 'me'], queryFn: () => apiRequest<AuthMe>('/v1/auth/me') });
  const login = useMutation({
    mutationFn: (pin: string) => apiRequest<AuthMe>('/v1/auth/pin', { method: 'POST', body: { pin } as unknown as BodyInit }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['auth', 'me'] }),
  });
  const logout = useMutation({
    mutationFn: () => apiRequest<AuthMe>('/v1/auth/logout', { method: 'POST', body: {} as unknown as BodyInit }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['auth', 'me'] }),
  });
  return { me, login, logout };
}
