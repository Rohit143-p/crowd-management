import { environment } from '../../../environments/environment';

export const API_ENDPOINTS = {
  auth: {
    login: `${environment.apiBaseUrl}/api/auth/login`,
  },
  sites: {
    list: `${environment.apiBaseUrl}/api/sites`,
  },
  analytics: {
    dwell: `${environment.apiBaseUrl}/api/analytics/dwell`,
    footfall: `${environment.apiBaseUrl}/api/analytics/footfall`,
    occupancy: `${environment.apiBaseUrl}/api/analytics/occupancy`,
    demographics: `${environment.apiBaseUrl}/api/analytics/demographics`,
    entryExit: `${environment.apiBaseUrl}/api/analytics/entry-exit`,
  },
  entries: {
    create: `${environment.apiBaseUrl}/api/entries`,
    exit: (id: string) => `${environment.apiBaseUrl}/api/entries/${encodeURIComponent(id)}/exit`,
  },
  alerts: {
    base: `${environment.apiBaseUrl}/api/alerts`,
  },
} as const;
