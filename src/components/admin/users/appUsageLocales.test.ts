import { createInstance } from 'i18next';
import { describe, expect, it } from 'vitest';
import en from '@/locales/en.json';
import fa from '@/locales/fa.json';
import ru from '@/locales/ru.json';
import zh from '@/locales/zh.json';

const resources = {
  en: { translation: en },
  fa: { translation: fa },
  ru: { translation: ru },
  zh: { translation: zh },
};

describe('labels for RICH VPN usage', () => {
  it.each(['ru', 'en', 'fa', 'zh'])('resolves all labels in %s without fallback', async (lng) => {
    const i18n = createInstance();
    await i18n.init({ lng, fallbackLng: false, resources });
    for (const name of ['hours', 'heading', 'favorite', 'any', 'minimum', 'maximum', 'atLeast',
      'upTo', 'range', 'invalid', 'apply', 'noData', 'value']) {
      const key = `admin.users.appUsage.${name}`;
      expect(i18n.t(key, { value: '1', min: '1', max: '2' })).not.toBe(key);
    }
    for (const dir of ['asc', 'desc']) {
      const key = `admin.users.sort.appHours.${dir}`;
      expect(i18n.t(key)).not.toBe(key);
    }
  });
  it('uses the requested Russian text', async () => {
    const i18n = createInstance();
    await i18n.init({ lng: 'ru', fallbackLng: false, resources });
    expect(i18n.t('admin.users.appUsage.heading')).toBe('Использование RICH VPN');
    expect(i18n.t('admin.users.appUsage.noData')).toBe('Нет данных');
  });
});
