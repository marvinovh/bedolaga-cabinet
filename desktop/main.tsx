import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router';
import { PlatformContext } from '@/platform/PlatformContext';
import { createWebAdapter } from '@/platform/adapters/WebAdapter';
import '@/styles/globals.css';
import { MobileApp } from '../mobile/MobileApp';
import { DemoScope } from '../mobile/demo';
import '../mobile/mobile.css';
import { DesktopShell } from './DesktopShell';
import './desktop.css';

const root = document.getElementById('desktop-root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <DemoScope.Provider value="desktop">
        <PlatformContext.Provider value={createWebAdapter()}>
          <HashRouter>
            <MobileApp renderShell={(props) => <DesktopShell {...props} />} />
          </HashRouter>
        </PlatformContext.Provider>
      </DemoScope.Provider>
    </StrictMode>,
  );
}
