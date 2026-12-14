import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import './index.css';
import { App } from './App.js';
import { tsr } from './tsr.js';
import { bootTheme } from './ui/themeBoot.js';

// tsr.ReactQueryProvider is nested INSIDE QueryClientProvider: anything that
// reaches for tsr.useQueryClient() throws on render without it.
const queryClient = new QueryClient();

bootTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <tsr.ReactQueryProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </tsr.ReactQueryProvider>
    </QueryClientProvider>
  </StrictMode>,
);
