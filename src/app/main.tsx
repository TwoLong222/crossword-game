import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { openStorage } from '../persistence/storage';
import '../ui/tokens.css';
import { App } from './App';
import { readSavedTheme } from './theme';

const container = document.getElementById('root');
if (!container) throw new Error('index.html has no #root element');

createRoot(container).render(
  <StrictMode>
    <App start={openStorage()} savedTheme={readSavedTheme()} build={__BUILD_TIME__} />
  </StrictMode>,
);
