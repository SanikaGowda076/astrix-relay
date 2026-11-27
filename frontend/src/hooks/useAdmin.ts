import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '@/api/admin';
import { authApi } from '@/api/auth';
import { demoApi } from '@/api/demo';
import type {
  DoctorUnavailabilityRequest,
  LoginRequest,
  SimulateScenarioRequest,
} from '@/types/api';

export const adminKeys = {
  me: ['auth', 'me'] as const,
  dashboard: (clinicId: string) => ['admin', 'dashboard', clinicId] as const,
  reviewTasks: (clinicId: string) => ['admin', 'review-tasks', clinicId] as const,
  auditEvents: (clinicId: string) => ['admin', 'audit-events', clinicId] as const,
};

export function useStaffLoginMutation() {
  return useMutation({
    mutationFn: (payload: LoginRequest) => authApi.login(payload),
  });
}

export function useStaffMeQuery(enabled = true) {
  return useQuery({
    queryKey: adminKeys.me,
    queryFn: () => authApi.me({ silentError: true }),
    enabled,
    retry: false,
  });
}

export function useStaffLogoutMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => authApi.logout({ silentError: true }),
    onSettled: () => {
      queryClient.clear();
    },
  });
}

export function useAdminDashboardQuery(clinicId?: string) {
  return useQuery({
    queryKey: adminKeys.dashboard(clinicId || ''),
    queryFn: () => adminApi.getDashboard(clinicId),
    enabled: Boolean(clinicId),
  });
}

export function useReviewTasksQuery(clinicId?: string) {
  return useQuery({
    queryKey: adminKeys.reviewTasks(clinicId || ''),
    queryFn: () => adminApi.listReviewTasks(clinicId),
    enabled: Boolean(clinicId),
  });
}

export function useResolveReviewTaskMutation(clinicId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, resolutionNotes }: { taskId: string; resolutionNotes: string }) =>
      adminApi.resolveReviewTask(taskId, resolutionNotes),
    onSuccess: () => {
      if (clinicId) {
        queryClient.invalidateQueries({ queryKey: adminKeys.reviewTasks(clinicId) });
        queryClient.invalidateQueries({ queryKey: adminKeys.dashboard(clinicId) });
      }
    },
  });
}

export function useDeclareDoctorUnavailabilityMutation(clinicId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      doctorId,
      payload,
    }: {
      doctorId: string;
      payload: DoctorUnavailabilityRequest;
    }) => adminApi.declareDoctorUnavailability(doctorId, clinicId, payload),
    onSuccess: () => {
      if (clinicId) {
        queryClient.invalidateQueries({ queryKey: adminKeys.reviewTasks(clinicId) });
        queryClient.invalidateQueries({ queryKey: adminKeys.auditEvents(clinicId) });
      }
    },
  });
}

export function useAuditEventsQuery(clinicId?: string) {
  return useQuery({
    queryKey: adminKeys.auditEvents(clinicId || ''),
    queryFn: () => adminApi.getAuditEvents(clinicId),
    enabled: Boolean(clinicId),
  });
}

export function useTestConnectorMutation() {
  return useMutation({
    mutationFn: (connectorId: string) => adminApi.testConnector(connectorId),
  });
}

export function useSimulateScenarioMutation() {
  return useMutation({
    mutationFn: (payload: SimulateScenarioRequest) => demoApi.simulateScenario(payload),
  });
}

export function useDemoResetMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => demoApi.reset(),
    onSuccess: () => {
      queryClient.invalidateQueries();
    },
  });
}
