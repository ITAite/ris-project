import axios from 'axios';
import { useAuthStore } from '../stores/authStore';
import { handleApiError } from './errorHandler';

// Если VITE_API_URL не задан — используем относительный URL '/api', чтобы
// запросы шли через прокси Vite dev server (или Nginx в продакшене).
// Это решает проблему CORS и sandbox-ограничений.
const API_BASE_URL = import.meta.env.VITE_API_URL || '';

export const apiClient = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  headers: { 'Content-Type': 'application/json' },
});

apiClient.interceptors.request.use(
  (config) => {
    const token = useAuthStore.getState().token;
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    // Не делаем logout/редирект при 401 на эндпоинте /auth/login —
    // это нормальный ответ "неверный логин или пароль".
    const url = error.config?.url || '';
    const isLoginEndpoint = url.includes('/auth/login');

    if (error.response?.status === 401 && !isLoginEndpoint) {
      useAuthStore.getState().logout();
      // Редиректим на /login только если мы не на /login (избегаем зацикливания)
      if (!window.location.pathname.startsWith('/login')) {
        window.location.href = '/login';
      }
      return Promise.reject(error);
    }

    // Для эндпоинта /auth/login показываем ошибку через handleApiError —
    // это позволяет пользователю увидеть "Неверный логин или пароль" в Alert.
    if (!isLoginEndpoint) {
      handleApiError(error);
    }
    return Promise.reject(error);
  }
);

export const authApi = {
  login: (login: string, password: string) =>
    apiClient.post('/auth/login', { login, password }),
  me: () => apiClient.get('/auth/me'),
  logout: () => apiClient.post('/auth/logout', {}),
  refresh: () => apiClient.post('/auth/refresh', {}),
};

export const patientsApi = {
  list: (params?: { search?: string; page?: number; limit?: number }) =>
    apiClient.get('/patients', { params }),
  get: (id: string) => apiClient.get(`/patients/${id}`),
  create: (data: unknown) => apiClient.post('/patients', data),
  update: (id: string, data: unknown) => apiClient.put(`/patients/${id}`, data),
  history: (id: string, params?: { date_from?: string; date_to?: string }) =>
    apiClient.get(`/patients/${id}/history`, { params }),
};

export const ordersApi = {
  list: (params?: { status?: string; patient_id?: string; search?: string; page?: number; limit?: number }) =>
    apiClient.get('/orders', { params }),
  get: (id: string) => apiClient.get(`/orders/${id}`),
  create: (data: unknown) => apiClient.post('/orders', data),
  updateStatus: (id: string, data: unknown) => apiClient.put(`/orders/${id}/status`, data),
  getStudy: (id: string) => apiClient.get(`/orders/${id}/study`),
};

export const reportsApi = {
  list: (params?: { order_id?: string; status?: string }) =>
    apiClient.get('/reports', { params }),
  create: (data: unknown) => apiClient.post('/reports', data),
  update: (id: string, data: unknown) => apiClient.put(`/reports/${id}`, data),
  sign: (id: string) => apiClient.post(`/reports/${id}/sign`, {}),
  issue: (id: string) => apiClient.post(`/reports/${id}/issue`, {}),
  secondOpinion: (reportId: string, data: unknown) =>
    apiClient.post(`/reports/${reportId}/second-opinion`, data),
  newVersion: (reportId: string) =>
    apiClient.post(`/reports/${reportId}/new-version`),
  pdf: (id: string) => apiClient.get(`/reports/${id}/pdf`, { responseType: 'blob' }),
};

export const orderPdfApi = {
  pdf: (id: string) => apiClient.get(`/orders/${id}/pdf`, { responseType: 'blob' }),
};

export const refsApi = {
  services: (params?: { modality?: string; search?: string }) =>
    apiClient.get('/refs/services', { params }),
  createService: (data: unknown) => apiClient.post('/refs/services', data),
  devices: (params?: { modality?: string; status?: string }) =>
    apiClient.get('/refs/devices', { params }),
  createDevice: (data: unknown) => apiClient.post('/refs/devices', data),
  updateDevice: (id: string, data: unknown) => apiClient.put(`/refs/devices/${id}`, data),
  deleteDevice: (id: string) => apiClient.delete(`/refs/devices/${id}`),
  icd10: (params?: { q?: string; chapter?: string; limit?: number }) =>
    apiClient.get('/refs/icd10', { params }),
  protocolTemplates: (params?: { modality?: string; service_id?: string }) =>
    apiClient.get('/refs/protocol-templates', { params }),
  createTemplate: (data: unknown) => apiClient.post('/refs/protocol-templates', data),
  updateTemplate: (id: string, data: unknown) => apiClient.put(`/refs/protocol-templates/${id}`, data),
  organization: () => apiClient.get('/refs/organization'),
  updateOrganization: (data: unknown) => apiClient.put('/refs/organization', data),
};

export const scheduleApi = {
  slots: (params: { device_id: string; date: string }) =>
    apiClient.get('/schedule/slots', { params }),
  createAppointment: (data: unknown) => apiClient.post('/schedule/appointments', data),
  updateAppointment: (id: string, data: unknown) => apiClient.put(`/schedule/appointments/${id}`, data),
  cancelAppointment: (id: string) => apiClient.delete(`/schedule/appointments/${id}`),
};

export const worklistApi = {
  list: (params?: { device_id?: string; status?: string; priority?: string }) =>
    apiClient.get('/worklist', { params }),
  markArrived: (orderId: string) => apiClient.post(`/worklist/${orderId}/arrived`),
  markInProgress: (orderId: string) => apiClient.post(`/worklist/${orderId}/in-progress`),
  qc: (orderId: string, params: { status: string; comment?: string }) =>
    apiClient.post(`/worklist/${orderId}/qc`, null, { params }),
  unmatched: () => apiClient.get('/worklist/unmatched'),
  resolveUnmatched: (unmatchedId: string, orderId: string) =>
    apiClient.post(`/worklist/unmatched/${unmatchedId}/resolve`, { order_id: orderId }),
};

export const statsApi = {
  dashboard: (period?: string) => apiClient.get('/stats/dashboard', { params: { period } }),
  turnaround: (params: { from: string; to: string }) =>
    apiClient.get('/stats/turnaround', { params }),
  export: (params: { format: string; from?: string; to?: string }) =>
    apiClient.get('/stats/export', { params, responseType: 'blob' }),
};

export const adminApi = {
  users: (params?: { role?: string; search?: string }) =>
    apiClient.get('/admin/users', { params }),
  createUser: (data: unknown) => apiClient.post('/admin/users', data),
  updateUser: (id: string, data: unknown) => apiClient.put(`/admin/users/${id}`, data),
  resetPassword: (userId: string, data: { new_password: string }) =>
    apiClient.post(`/admin/users/${userId}/reset-password`, data),
  changePassword: (data: { current_password: string; new_password: string }) =>
    apiClient.post('/admin/change-password', data),
  loginHistory: (userId: string) => apiClient.get(`/admin/users/${userId}/login-history`),
  audit: (params?: { entity_type?: string; page?: number; limit?: number }) =>
    apiClient.get('/admin/audit', { params }),
};

export const dicomApi = {
  getViewerUrl: (studyInstanceUid: string, orthancStudyId?: string) =>
    apiClient.get(`/dicom/viewer-url/${studyInstanceUid}`, {
      params: orthancStudyId ? { orthanc_study_id: orthancStudyId } : undefined,
    }),
};

export const notificationsApi = {
  cito: () => apiClient.get('/notifications/cito'),
};
