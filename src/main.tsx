import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {AuthProvider} from './context/AuthContext.tsx';
import {RadioProvider} from './context/RadioContext.tsx';
import './index.css';

// Safely suppress unhandled media source errors from unplayable/empty audio or video elements
if (typeof window !== 'undefined') {
  const isMediaSourceNoise = (msg: string) =>
    msg.includes('has no supported sources') ||
    msg.includes('MEDIA_ELEMENT_ERROR') ||
    msg.includes('HTMLMediaElement');

  window.addEventListener(
    'error',
    (event) => {
      const msg = event?.message || '';
      if (typeof msg === 'string' && isMediaSourceNoise(msg)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true
  );

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason;
    const msg = typeof reason === 'string' ? reason : reason?.message || '';
    const name = reason?.name || '';
    if (
      name === 'NotSupportedError' ||
      (typeof msg === 'string' && isMediaSourceNoise(msg))
    ) {
      event.preventDefault();
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <RadioProvider>
        <App />
      </RadioProvider>
    </AuthProvider>
  </StrictMode>,
);

