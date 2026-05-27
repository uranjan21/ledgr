import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider, lightTheme } from '@ledgr/ui';
import './index.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/*
      ThemeProvider injects the @ledgr/ui design system + global reset.
      `globalStyles={false}` because index.css still owns the page reset during
      the Tailwind → @ledgr/ui migration. Will flip to true once the migration
      completes and index.css is removed.
    */}
    <ThemeProvider theme={lightTheme} globalStyles={true}>
      <App />
    </ThemeProvider>
  </StrictMode>,
);
