import type { StaffProfile } from '@/types/api';

const TOKEN_KEY = 'astrix_staff_token';
const PROFILE_KEY = 'astrix_staff_profile';
const ACTIVE_CLINIC_KEY = 'astrix_active_clinic_id';

export function getStaffToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStaffAuth(token: string, profile: StaffProfile): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  const clinicIds = Object.keys(profile.memberships || {});
  if (clinicIds.length > 0 && !localStorage.getItem(ACTIVE_CLINIC_KEY)) {
    localStorage.setItem(ACTIVE_CLINIC_KEY, clinicIds[0]);
  }
}

export function getStaffProfile(): StaffProfile | null {
  const raw = localStorage.getItem(PROFILE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StaffProfile;
  } catch {
    return null;
  }
}

export function getActiveClinicId(): string | null {
  const stored = localStorage.getItem(ACTIVE_CLINIC_KEY);
  if (stored) return stored;
  const profile = getStaffProfile();
  const keys = profile ? Object.keys(profile.memberships || {}) : [];
  return keys[0] || null;
}

export function setActiveClinicId(clinicId: string): void {
  localStorage.setItem(ACTIVE_CLINIC_KEY, clinicId);
}

export function clearStaffAuth(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(PROFILE_KEY);
  localStorage.removeItem(ACTIVE_CLINIC_KEY);
}
