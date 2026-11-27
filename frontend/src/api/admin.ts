import { apiRequest, resolveTenantClinicId, type RequestOptions } from '@/lib/apiClient';
import type {
  AdminDashboardResponse,
  AuditEventResponse,
  ConnectorTestResponse,
  DoctorUnavailabilityRequest,
  DoctorUnavailabilityResponse,
  ResolveTaskResponse,
  StaffReviewTaskResponse,
} from '@/types/api';

export const adminApi = {
  getDashboard: (clinicId?: string, options?: RequestOptions) => {
    const cid = resolveTenantClinicId(clinicId);
    return apiRequest<AdminDashboardResponse>(
      `/admin/dashboard?clinic_id=${encodeURIComponent(cid)}`,
      { ...options, auth: true },
    );
  },

  listReviewTasks: (clinicId?: string, options?: RequestOptions) => {
    const cid = resolveTenantClinicId(clinicId);
    return apiRequest<StaffReviewTaskResponse[]>(
      `/admin/review-tasks?clinic_id=${encodeURIComponent(cid)}`,
      { ...options, auth: true },
    );
  },

  resolveReviewTask: (
    taskId: string,
    resolutionNotes: string,
    options?: RequestOptions,
  ) =>
    apiRequest<ResolveTaskResponse>(
      `/admin/review-tasks/${encodeURIComponent(taskId)}/resolve`,
      {
        ...options,
        method: 'POST',
        body: { resolution_notes: resolutionNotes },
        auth: true,
      },
    ),

  declareDoctorUnavailability: (
    doctorId: string,
    clinicId: string | undefined,
    payload: DoctorUnavailabilityRequest,
    options?: RequestOptions,
  ) => {
    const cid = resolveTenantClinicId(clinicId);
    return apiRequest<DoctorUnavailabilityResponse>(
      `/admin/doctors/${encodeURIComponent(doctorId)}/unavailability?clinic_id=${encodeURIComponent(cid)}`,
      {
        ...options,
        method: 'POST',
        body: payload,
        auth: true,
      },
    );
  },

  getAuditEvents: (clinicId?: string, options?: RequestOptions) => {
    const cid = resolveTenantClinicId(clinicId);
    return apiRequest<AuditEventResponse[]>(
      `/admin/audit-events?clinic_id=${encodeURIComponent(cid)}`,
      { ...options, auth: true },
    );
  },

  testConnector: (connectorId: string, options?: RequestOptions) =>
    apiRequest<ConnectorTestResponse>(
      `/admin/connectors/${encodeURIComponent(connectorId)}/test`,
      {
        ...options,
        method: 'POST',
        auth: true,
      },
    ),

  // TODO: Backend admin/dashboard.py does not yet expose endpoints for:
  // - GET /admin/appointments (clinic appointment listing)
  // - GET /admin/schedules (ScheduleRule / ScheduleException listing)
  // - GET /admin/connectors (ConnectorConfiguration listing)
  // - GET /admin/jobs (BackgroundJob / WebhookEvent / OutboxEvent listing)
};
