import apiClient from './client';

export type IndividualServerStatus = 'discussing' | 'approved' | 'declined' | 'cancelled';
export interface IndividualServerRequest {
  id: number;
  user_id: number;
  status: IndividualServerStatus;
  requested_location: string;
  monthly_budget_rub: number;
  approved_location: string | null;
  monthly_price_rub: number | null;
  period_days?: number | null;
  traffic_limit_gb?: number | null;
  device_limit?: number | null;
  first_period_prepaid?: boolean | null;
  standard_locations?: string[] | null;
  can_cancel?: boolean;
  subscription_id?: number | null;
  subscription_termination_status?: 'pending' | 'cancelled' | null;
  can_terminate_subscription?: boolean;
  cancellation_reason?: string | null;
  cancelled_at?: string | null;
  squad_ids?: string[];
  tariff_id: number | null;
  created_at: string;
  updated_at: string;
}
export interface IndividualServerOption {
  id: number;
  squad_uuid: string;
  display_name: string;
  country_code: string | null;
}
export interface IndividualServerApproval {
  location: string;
  monthly_price_rub: number;
  squad_ids: string[];
  period_days: number;
  traffic_limit_gb: number;
  device_limit: number;
  first_period_prepaid: boolean;
}

const base = '/cabinet/admin/tariffs/individual-server';
export const adminIndividualServers = {
  async list(limit: number, offset: number) {
    const { data } = await apiClient.get<{ requests: IndividualServerRequest[]; total: number }>(
      base + '/requests',
      { params: { limit, offset } },
    );
    return data;
  },
  async servers() {
    const { data } = await apiClient.get<{ servers: IndividualServerOption[] }>(base + '/servers');
    return data.servers;
  },
  async cancel(id: number, reason: string | null) {
    const { data } = await apiClient.post<{ request: IndividualServerRequest }>(
      base + '/requests/' + id + '/cancel', { reason },
    );
    return data.request;
  },
  async terminate(requestId: number, subscriptionId: number) {
    const { data } = await apiClient.post<{ request: IndividualServerRequest }>(
      base + '/requests/' + requestId + '/terminate-subscription', { subscription_id: subscriptionId, reason: null },
    );
    return data.request;
  },
  async approve(id: number, body: IndividualServerApproval) {
    const { data } = await apiClient.post<{ request: IndividualServerRequest }>(
      base + '/requests/' + id + '/approve', body,
    );
    return data.request;
  },
};
