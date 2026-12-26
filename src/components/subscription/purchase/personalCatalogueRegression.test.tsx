// @vitest-environment jsdom
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import { TariffPickerGrid } from "./TariffPickerGrid";
import { TariffPickerLite } from "./TariffPickerLite";
import type { Tariff, Subscription } from "@/types";
const api = vi.hoisted(() => ({ get: vi.fn(), create: vi.fn() }));
vi.mock("@/api/individualServer", () => ({ individualServerApi: api }));
vi.mock("@/store/auth", () => ({ useAuthStore: (select: (state: unknown) => unknown) => select({ user: { id: 7001 } }) }));
vi.mock("@/hooks/useCurrency", () => ({ useCurrency: () => ({ formatAmount: String, currencySymbol: "₽" }) }));
vi.mock("@/hooks/usePromoDiscount", () => ({ usePromoDiscount: () => ({ applyPromoDiscount: (price: number) => ({ price, original: null, percent: null, isPromoGroup: false }) }) }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: "ru" } }), Trans: ({ children }: {children?: unknown}) => children ?? null, initReactI18next: {type: "3rdParty", init: () => {}} }));
const tariff: Tariff = { id: 1, name: "Standard", description: null, tier_level: 1, device_limit: 3, traffic_limit_gb: 100, traffic_limit_label: "100 GB", is_unlimited_traffic: false, extra_devices_count: 0, periods: [{ days: 30, months: 1, label: "30 days", price_kopeks: 10000, price_label: "100 ₽", price_per_month_kopeks: 10000, price_per_month_label: "100 ₽" }], is_available: true, is_current: false, servers: [], servers_count: 0 };
afterEach(() => { cleanup(); vi.clearAllMocks(); });
for (const Picker of [TariffPickerGrid, TariffPickerLite]) {
  it.each([null, { id: 12, tariff_id: 1, is_active: true } as Subscription])(`offers the personal server for ${Picker.name} with or without a subscription (%s)`, async subscription => {
    api.get.mockResolvedValue({ request: null, standard_preview_locations: ["Finland"] });
    const client = new QueryClient({defaultOptions:{queries:{retry:false}}});
    render(<QueryClientProvider client={client}><MemoryRouter><Picker tariffs={[tariff]} subscription={subscription} purchaseOptions={undefined} isTariffsMode isMultiTariff={false} onSelectTariff={vi.fn()} onSwitchTariff={vi.fn()} /></MemoryRouter></QueryClientProvider>);
    expect(screen.getByText("Standard")).toBeTruthy();
    const card = await screen.findByRole("button", {name: /rv.pick.individual.title/});
    fireEvent.click(card); expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(api.create).not.toHaveBeenCalled();
  });
}
