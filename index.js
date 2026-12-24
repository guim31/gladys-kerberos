// -----------------------------------------------------------------------------
// Entry point of the Kerberos.io integration for Gladys Assistant: the SDK
// wiring only (src/app.js registers every handler before connect()).
//
// The Gladys supervisor gives the container GLADYS_HOST_API_URL,
// GLADYS_INTEGRATION_TOKEN and GLADYS_INTEGRATION_SELECTOR: the SDK reads them.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { registerHandlers } from './src/app.js';

const gladys = new GladysIntegration();
const app = registerHandlers(gladys);

gladys.handleShutdown(() => app.stop());

logger.info('Starting the Kerberos.io integration');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
