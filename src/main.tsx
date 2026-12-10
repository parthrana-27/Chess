import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { ProgressProvider } from './context/ProgressContext.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <ProgressProvider>
      <App />
    </ProgressProvider>
  </ErrorBoundary>
);
