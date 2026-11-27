import { apiRequest, type RequestOptions } from '@/lib/apiClient';
import type {
  DemoResetResponse,
  SimulateScenarioRequest,
  SimulateScenarioResponse,
} from '@/types/api';

export const demoApi = {
  simulateScenario: (payload: SimulateScenarioRequest, options?: RequestOptions) =>
    apiRequest<SimulateScenarioResponse>('/demo/simulate-scenario', {
      ...options,
      method: 'POST',
      body: payload,
    }),

  reset: (options?: RequestOptions) =>
    apiRequest<DemoResetResponse>('/demo/reset', {
      ...options,
      method: 'POST',
    }),
};
