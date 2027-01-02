import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/studio.css';
import './styles/globals.css';
import App from './App';
import { StudioProvider } from './design/StudioProvider';
import { initNative } from './core/launch';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StudioProvider>
      <App />
    </StudioProvider>
  </StrictMode>,
);
void initNative();
