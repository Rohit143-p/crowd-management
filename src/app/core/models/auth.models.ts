export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthUser {
  id?: string;
  name?: string;
  email: string;
  role?: string;
  siteId?: string;
  tenantName?: string;
}

export interface AuthSession {
  token: string;
  user: AuthUser;
  isDemo?: boolean;
}
