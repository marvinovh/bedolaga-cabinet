// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { BlockButtons } from './BlockButtons';
import { copyToClipboard } from '@/utils/clipboard';

vi.mock('@/utils/clipboard', () => ({ copyToClipboard: vi.fn().mockResolvedValue(undefined) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('copies the RICH key even when ordinary subscription links are hidden', async () => {
  render(
    <BlockButtons
      buttons={[{ type: 'copyButton', link: '{{RICH_AUTH_KEY}}', text: { en: 'Copy key' } }]}
      variant="light"
      subscriptionUrl="https://sub.richvpn.fun/Test_token-123?source=web#device"
      hideLink
      getLocalizedText={(text) => text?.en || ''}
      getBaseTranslation={() => ''}
      getSvgHtml={() => ''}
      onOpenDeepLink={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByText('Copy key'));
  await waitFor(() => expect(copyToClipboard).toHaveBeenCalledWith('RICH-Test_token-123'));
});
