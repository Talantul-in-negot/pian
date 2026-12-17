import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { startRobot } from './robot';
import { startShared } from './shared';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

startShared(); // statistics and rewards, the shared modules; do nothing if their scripts did not load
startRobot(); // the shared robot; does nothing if its script did not load
