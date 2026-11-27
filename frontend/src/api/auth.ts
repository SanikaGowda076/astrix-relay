import { apiRequest, type RequestOptions } from '@/lib/apiClient';
import type { LoginRequest, LoginResponse, LogoutResponse, StaffProfile } from '@/types/api';

export const authApi = {
  login: (payload: LoginRequest, options?: RequestOptions) =>
    apiRequest<LoginResponse>('/auth/login', {
      ...options,
      method: 'POST',
      body: payload,
    }),

  me: (options?: RequestOptions) =>
    apiRequest<StaffProfile>('/auth/me', { ...options, auth: true }),

  logout: (options?: RequestOptions) =>
    apiRequest<LogoutResponse>('/auth/logout', {
      ...options,
      method: 'POST',
      auth: true,
    }),

  // TODO: StaffSession model & REFRESH_TOKEN_EXPIRE_DAYS exist in backend,
  // but no POST /auth/refresh endpoint is implemented in backend/app/api/v1/auth.py.
};
