import React from 'react';
import { createRoot } from 'react-dom/client';
import '@farmer/ui';
import { AppShell } from './app/AppShell.js';
import './styles.css';
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
createRoot(document.getElementById('root')!).render(<React.StrictMode><AppShell /></React.StrictMode>);
