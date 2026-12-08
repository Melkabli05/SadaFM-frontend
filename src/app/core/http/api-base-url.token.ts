import { InjectionToken } from '@angular/core';
import { environment } from '../../../environments/environment';

export function normalizeApiBaseUrl(apiBaseUrl: string): string {
  return apiBaseUrl.trim().replace(/\/+$/, '') || '/api';
}

export function buildApiUrl(apiBaseUrl: string, path: string): string {
  return `${normalizeApiBaseUrl(apiBaseUrl)}/${path.replace(/^\/+/, '')}`;
}

export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',
  factory: () => normalizeApiBaseUrl(environment.apiBaseUrl),
});
