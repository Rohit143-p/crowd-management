import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, map, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { API_ENDPOINTS } from '../config/api-endpoints';
import { AuthSession, LoginRequest } from '../models/auth.models';
import { normalizeAuthSession } from '../utils/api-normalizer';

const SESSION_STORAGE_KEY = 'cms_auth_session_v1';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly sessionState = signal<AuthSession | null>(this.restoreSession());

  readonly session = this.sessionState.asReadonly();
  readonly isAuthenticated = computed(() => this.sessionState() !== null);
  readonly isDemoMode = computed(() => this.sessionState()?.isDemo === true);
  readonly currentUser = computed(() => this.sessionState()?.user ?? null);

  getAccessToken(): string | null {
    const current = this.sessionState();
    if (!current || current.isDemo) {
      return null;
    }
    return current.token;
  }

  login(credentials: LoginRequest): Observable<AuthSession> {
    return this.http.post<unknown>(API_ENDPOINTS.auth.login, credentials).pipe(
      map((response) => normalizeAuthSession(response, credentials.email)),
      tap((session) => this.persistSession(session)),
      catchError((error: unknown) => throwError(() => new Error(this.extractAuthError(error)))),
    );
  }

  enterDemoMode(email = 'operator@kloudspot.demo'): void {
    const demoSession: AuthSession = {
      token: 'demo-preview-session',
      isDemo: true,
      user: {
        id: 'demo-user',
        name: 'Operations Lead (Demo)',
        email,
        role: 'Venue Operations',
        siteId: environment.defaultSiteId,
        tenantName: 'Kloudspot Demo Venue',
      },
    };
    this.persistSession(demoSession);
  }

  logout(redirectToLogin = true): void {
    this.sessionState.set(null);
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage restriction errors in private browsing contexts
    }
    if (redirectToLogin) {
      void this.router.navigate(['/login']);
    }
  }

  private persistSession(session: AuthSession): void {
    this.sessionState.set(session);
    try {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } catch {
      // Session remains active in memory even if sessionStorage is unavailable
    }
  }

  private restoreSession(): AuthSession | null {
    try {
      const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AuthSession;
      if (parsed && typeof parsed.token === 'string' && parsed.user?.email) {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  }

  private extractAuthError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'Unable to reach the authentication server. Verify network/VPN access or use Demo Preview.';
      }
      if (error.status === 401 || error.status === 403) {
        return 'Invalid email / login ID or password. Please try again.';
      }
      const body = error.error as Record<string, unknown> | null;
      const serverMsg =
        body && typeof body['message'] === 'string'
          ? body['message']
          : body && typeof body['error'] === 'string'
            ? body['error']
            : '';
      if (serverMsg) {
        return serverMsg;
      }
      return `Authentication failed (HTTP ${error.status}).`;
    }
    if (error instanceof Error && error.message) {
      return error.message;
    }
    return 'Authentication failed. Please check your credentials.';
  }
}
