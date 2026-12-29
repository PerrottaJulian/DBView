import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@xyflow/react/dist/style.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/600.css';
import './styles/tokens.css';
import './styles/global.css';
import App from './App';
import { BridgeClient } from './bridge/client';
import { createDefaultBridgeTransport } from './bridge/transport';

const bridgeClient = new BridgeClient(createDefaultBridgeTransport());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App client={bridgeClient} />
  </StrictMode>,
);
