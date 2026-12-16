import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@boundui/tokens/tokens.css';
import '@boundui/ui/base.css';
import '@boundui/ui/styles.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
