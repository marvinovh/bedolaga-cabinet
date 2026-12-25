// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ admin: false }));
vi.mock("@/store/auth", () => ({ useAuthStore: (select: (state: unknown) => unknown) => select({ user: { id: 7001 }, isAdmin: m.admin }) }));
import { PlatformProvider } from '@/platform';
vi.mock('@/hooks/useBranding', () => ({ useBranding: () => ({ appName: 'RICH VPN', logoLetter: 'R', hasCustomLogo: false, logoUrl: null }) }));
import { Wrapped } from "./Wrapped";
afterEach(cleanup);
it("hides Wrapped for ordinary accounts", () => {
  m.admin = false; const { container } = render(<PlatformProvider><Wrapped /></PlatformProvider>); expect(container.textContent).toBe("");
});
it("preserves Wrapped entry for administrators", () => {
  m.admin = true; render(<PlatformProvider><Wrapped /></PlatformProvider>); expect(screen.getByRole("button", { name: /Rich Wrapped/ })).toBeTruthy();
});
