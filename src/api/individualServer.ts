import apiClient from './client';
import type { RenewalOption } from '@/types';

export type IndividualServerStatus = 'discussing' | 'approved' | 'declined' | 'cancelled';

export interface IndividualServerRequest {
  id: number;
  status: IndividualServerStatus;
  requested_location: string;
  monthly_budget_rub: number;
  approved_location: string | null;
  monthly_price_rub: number | null;
  period_days?: number | null;
  traffic_limit_gb?: number | null;
  device_limit?: number | null;
  standard_locations?: string[] | null;
  first_period_prepaid?: boolean;
  cancelled_at?: string | null;
  cancellation_reason?: string | null;
  tariff_id: number | null;
  created_at: string;
  updated_at: string;
}

export type IndividualServerPayload = Pick<
  IndividualServerRequest,
  'requested_location' | 'monthly_budget_rub'
>;
export interface IndividualServerResponse {
  request: IndividualServerRequest | null;
  /** Only present when the server confirms the included Standard locations. */
  standard_preview_locations?: string[] | null;
  can_request_new?: boolean;
}

export interface IndividualServerSubscription {
  id: number;
  tariff_id: number;
  status: string;
  end_date: string | null;
  subscription_url: string | null;
  autopay_enabled: boolean;
  autopay_days_before: number;
  price_kopeks: number;
  period_days: number;
  traffic_limit_gb?: number;
  device_limit?: number;
}

const PATH = '/cabinet/individual-server';
const lifecycle = '/cabinet/subscription';
const scope = (subscriptionId: number) => ({
  params: { subscription_id: subscriptionId, individual_server: true },
});

export const individualServerApi = {
  async get(signal?: AbortSignal): Promise<IndividualServerResponse> {
    return (await apiClient.get<IndividualServerResponse>(PATH, { signal })).data;
  },
  async getSubscription(tariffId: number, signal?: AbortSignal): Promise<IndividualServerSubscription | null> {
    return (await apiClient.get<IndividualServerSubscription | null>(
      '/cabinet/subscription/individual-server-subscription', { params: { tariff_id: tariffId }, signal },
    )).data;
  },
  async getRenewalOptions(subscriptionId: number): Promise<RenewalOption[]> {
    return (await apiClient.get<RenewalOption[]>(lifecycle + '/renewal-options', scope(subscriptionId))).data;
  },
  async renewSubscription(subscriptionId: number, operationId: string, expectedEndDate: string, periodDays: number) {
    return (await apiClient.post<{ message: string; new_end_date: string; amount_paid_kopeks: number }>(
      lifecycle + '/renew',
      { period_days: periodDays, operation_id: operationId, expected_end_date: expectedEndDate },
      scope(subscriptionId),
    )).data;
  },
  async updateAutopay(subscriptionId: number, enabled: boolean) {
    return (await apiClient.patch<{ autopay_enabled: boolean; autopay_days_before: number; message: string }>(
      lifecycle + '/autopay', { enabled }, scope(subscriptionId),
    )).data;
  },
  async create(payload: IndividualServerPayload): Promise<IndividualServerResponse> {
    return (await apiClient.post<IndividualServerResponse>(PATH, payload)).data;
  },
};
