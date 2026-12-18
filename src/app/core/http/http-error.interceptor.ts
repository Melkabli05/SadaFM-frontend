import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { inject, Injector } from '@angular/core';
import { catchError } from 'rxjs';
import { GoogleAnalyticsService } from '../services/google-analytics';
import { isDmApiPath, isPrivateMessagingPath } from './private-messaging-path';
import { ApiError, isPlainObject, readProp } from './api-error';

import { SessionExpiryHandler } from './session-expiry';

export { ApiError } from './api-error';

export const httpErrorInterceptor: HttpInterceptorFn = (request, next) => {
  const injector = inject(Injector);

  return next(request).pipe(
    catchError((error: unknown) => {
      if (
        isAuthSessionError(error) ||
        (error instanceof HttpErrorResponse &&
          error.status === 401 &&
          request.headers.has('Authorization'))
      ) {
        injector.get(SessionExpiryHandler).handle();
      }
      // Only server-side and network failures count: 4xx responses
      // (validation, expired sessions, missing resources) are expected app
      // behaviour, not errors. No Router here on purpose — injecting it
      // into an interceptor risks a Router/HttpClient cycle — so the page
      // path comes from location instead. Never the error detail/message:
      // those can contain user text.
      if (!(error instanceof HttpErrorResponse)) throw error;
      const privateDm = isDmApiPath(request.url);
      const apiError = new ApiError(error, privateDm);
      if (
        !privateDm &&
        (error.status === 0 || error.status >= 500) &&
        !isPrivateMessagingPath(request.url)
      ) {
        const pagePath = typeof window !== 'undefined' ? window.location.pathname : '';
        injector.get(GoogleAnalyticsService).sendEvent('app_error', {
          error_type: apiError.type,
          error_status: apiError.status,
          ...(pagePath ? { page_path: pagePath } : {}),
        });
      }
      throw apiError;
    }),
  );
};

const AUTH_SESSION_ERROR_RE =
  /missing refresh token|login_required|consent_required|interaction_required|invalid_grant/i;

export function isAuthSessionError(error: unknown): boolean {
  if (error instanceof Error) {
    return AUTH_SESSION_ERROR_RE.test(error.message);
  }
  if (isPlainObject(error)) {
    const code = readProp(error, 'error');
    const description = readProp(error, 'error_description');
    return (
      (typeof code === 'string' && AUTH_SESSION_ERROR_RE.test(code)) ||
      (typeof description === 'string' && AUTH_SESSION_ERROR_RE.test(description))
    );
  }
  return false;
}

export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.message) {
    return error.message;
  }
  if (isAuthSessionError(error)) {
    return 'You were signed out. Sign in again.';
  }
  return fallback;
}
