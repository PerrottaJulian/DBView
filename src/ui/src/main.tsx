import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@xyflow/react/dist/style.css';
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
