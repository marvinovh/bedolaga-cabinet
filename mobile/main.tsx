import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router';
import { PlatformContext } from '@/platform/PlatformContext';
import { createWebAdapter } from '@/platform/adapters/WebAdapter';
import '@/styles/globals.css';
import { MobileApp } from './MobileApp';
import './mobile.css';

const root = document.getElementById('mobile-root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <PlatformContext.Provider value={createWebAdapter()}>
        <HashRouter>
          <MobileApp />
        </HashRouter>
      </PlatformContext.Provider>
    </StrictMode>,
  );
}
