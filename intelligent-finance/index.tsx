import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { analyticsService } from './services/analyticsService';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

// Initialize analytics
analyticsService.track('app_loaded', {
  timestamp: new Date().toISOString(),
  user_agent: navigator.userAgent,
  screen_resolution: `${screen.width}x${screen.height}`,
  viewport: `${window.innerWidth}x${window.innerHeight}`
});

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);