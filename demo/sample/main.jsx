import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import SamplePage from './SamplePage.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <SamplePage />
  </StrictMode>
);
