import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';

/* Tailwind layers plus the single import of Leaflet's stylesheet. */
import 'leaflet/dist/leaflet.css';
import './index.css';

import App from './App';
import ToastHost from './components/ToastHost';
import { AuthProvider } from './contexts/AuthContext';
import { SocketProvider } from './contexts/SocketContext';
import { ToastProvider } from './contexts/ToastContext';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        {/* The socket needs the token, so it sits inside AuthProvider. */}
        <SocketProvider>
          <ToastProvider>
            <App />
            <ToastHost />
          </ToastProvider>
        </SocketProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
