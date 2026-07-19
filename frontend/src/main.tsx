import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '@ledgr/ui';
import { lightTheme } from './theme';
import './index.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/*
      ThemeProvider injects the @ledgr/ui design system + its global reset.
      index.css is ALSO still imported and still carries a reset — but not a
      redundant one: GlobalStyles only zeroes html/body, headings, p and lists,
      while index.css additionally zeroes margin/padding on `*`. That universal
      rule is load-bearing for current layouts, so don't drop index.css without
      re-checking spacing across pages first.
    */}
    <ThemeProvider theme={lightTheme} globalStyles={true}>
      <App />
    </ThemeProvider>
  </StrictMode>,
);
