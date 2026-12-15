export interface EnvironmentConfig {
  production: boolean;
  apiBaseUrl: string;
  socketUrl: string;
  defaultSiteId: string;
}

export const environment: EnvironmentConfig = {
  production: true,
  apiBaseUrl: '',
  socketUrl: '',
  defaultSiteId: '8bd0d580-fdac-44a4-a6e4-367253099c4e',
};
