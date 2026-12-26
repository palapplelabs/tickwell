import { createRoot } from 'react-dom/client';
import '@fontsource-variable/figtree';
import { App } from './App.tsx';
import { AuthGate } from './AuthGate.tsx';
import './styles.css';

createRoot(document.getElementById('root')!).render(<AuthGate><App /></AuthGate>);
