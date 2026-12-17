import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { startRobot } from './robot';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

startRobot(); // the shared robot; does nothing if its script did not load
