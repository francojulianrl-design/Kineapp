import { createRoot } from 'react-dom/client';
import { initPWAInstallStore } from './utils/pwaInstallStore';
import App from './App.tsx';
import './index.css';

initPWAInstallStore();

createRoot(document.getElementById('root')!).render(<App />);
