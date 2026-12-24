// -----------------------------------------------------------------------------
// A complete test world: the SDK's fake Gladys and simulated Kerberos agents
// (test/helpers/fakeKerberos.js), with the integration wired on top through
// registerHandlers. No periodic timer runs: the tests call the hub's cycles,
// and the clock is the world's own (`world.clock.now`, moved by `advance`).
// -----------------------------------------------------------------------------

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { FakeKerberos } from './fakeKerberos.js';

// The integration logs its life; keep the test output readable.
process.env.LOG_LEVEL ??= 'silent';
process.env.TZ = 'Europe/Paris';

export const ADDRESSES = ['192.0.2.10:8080', '192.0.2.10:8081'];
export const DEFAULT_CONFIG = { agents: ADDRESSES.join(', '), language: 'en' };

/** Two agents, as recorded: "Entree" and "Jardin". */
export function twoAgents() {
  const server = new FakeKerberos();
  server.add(ADDRESSES[0], { name: 'Entree' });
  server.add(ADDRESSES[1], { name: 'Jardin' });
  return server;
}

/**
 * @param {object} [options]
 * @param {FakeKerberos} [options.server]
 * @param {object} [options.config] raw integration config
 * @param {Array} [options.created] devices already created in Gladys
 */
export async function createWorld({
  server = twoAgents(),
  config = DEFAULT_CONFIG,
  created = [],
  connect = true,
  timings = {},
} = {}) {
  const clock = { at: Date.parse('2026-12-24T10:52:00Z') };
  const gladys = createFakeGladys({ config, devices: created });
  const app = registerHandlers(gladys, {
    fetch: server.fetch,
    now: () => clock.at,
    timers: false,
    timings: { settleMs: 0, ...timings },
    sleep: async () => {},
  });
  if (connect) {
    await gladys.connect();
    await app.ready;
    await app.hub.idle();
  }
  const advance = (ms) => {
    clock.at += ms;
  };
  return { gladys, fake: gladys.fake, server, app, hub: app.hub, clock, advance };
}

/** Add every discovered device in Gladys, as the user would. */
export async function createAll(world) {
  for (const device of world.fake.discoveredDevices) {
    await world.fake.deviceCreated(device);
  }
  await world.hub.idle();
}

export { FakeKerberos };
