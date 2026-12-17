import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { applySiteTheme, currentSiteConfig } from './config/siteConfig';
import './index.css';
import { App } from './App';

// Aplica identidad visual y variables CSS antes del primer render (0 ms, sin FOUC)
applySiteTheme(currentSiteConfig);

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('No se encontró el elemento #root en index.html');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
