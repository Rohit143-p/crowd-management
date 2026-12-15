export type AlertSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info';

export type SocketConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'demo'
  | 'error';

export interface CrowdAlertEvent {
  id: string;
  actionType: 'entry' | 'exit' | 'alert' | string;
  zone: string;
  site: string;
  severity: AlertSeverity;
  message: string;
  visitorName?: string;
  timestamp: string;
  read: boolean;
}

export interface LiveOccupancyEvent {
  siteId?: string;
  site?: string;
  zone: string;
  floor?: string;
  occupancy: number;
  totalOccupancy?: number;
  capacity?: number;
  timestamp: string;
}
