// -----------------------------------------------------------------------------
// Integration configuration: defaults (they mirror the `default` values of the
// manifest `config_schema`, see test/manifest.test.js) and normalization, so
// the rest of the code never deals with strings, blanks or `undefined`.
// -----------------------------------------------------------------------------

import { parseAgentUrl } from './kerberos/client.js';

export const LANGUAGES = ['en', 'fr', 'de', 'es'];

// Seconds between two readings of each agent (`poll_interval`): stream state,
// new recordings (motion), recording count.
export const POLL_INTERVALS = [5, 10, 30];

// Seconds between two images sent to Gladys (`snapshot_interval`); 0: only on
// motion and on request. A new recording also sends one at once.
export const SNAPSHOT_INTERVALS = [0, 30, 60, 300, 900];

// Seconds the motion sensor stays at 1 after a new recording (`motion_hold`).
export const MOTION_HOLDS = [30, 60, 120, 300];

// At most this many agents: one Gladys device each.
export const MAX_AGENTS = 32;

export const DEFAULT_CONFIG = {
  agents: '',
  username: 'root',
  poll_interval: '5',
  snapshot_interval: '60',
  motion_hold: '60',
  allow_recording_control: false,
  language: 'fr',
};

function pick(value, allowed, fallback) {
  const number = Number(value);
  return allowed.includes(number) ? number : Number(fallback);
}

/**
 * The agent addresses typed by the user: separated by commas, semicolons,
 * spaces or line breaks. Returns the valid ones (deduplicated, in order) and
 * the rejected entries.
 */
export function parseAgentList(text) {
  const agents = [];
  const invalid = [];
  const seen = new Set();
  for (const entry of String(text ?? '').split(/[\s,;]+/)) {
    if (!entry) {
      continue;
    }
    const agent = parseAgentUrl(entry);
    if (!agent) {
      invalid.push(entry);
      continue;
    }
    if (!seen.has(agent.id) && agents.length < MAX_AGENTS) {
      seen.add(agent.id);
      agents.push(agent);
    }
  }
  return { agents, invalid };
}

/**
 * @param {Record<string, unknown>} raw the configuration returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const { agents, invalid } = parseAgentList(source.agents ?? DEFAULT_CONFIG.agents);
  const username = String(source.username ?? '').trim();
  return {
    agents,
    invalid,
    // Kerberos Agent's own defaults (AGENT_USERNAME / AGENT_PASSWORD): root / root.
    username: username || DEFAULT_CONFIG.username,
    password: typeof source.password === 'string' && source.password ? source.password : 'root',
    pollSeconds: pick(source.poll_interval, POLL_INTERVALS, DEFAULT_CONFIG.poll_interval),
    snapshotSeconds: pick(
      source.snapshot_interval,
      SNAPSHOT_INTERVALS,
      DEFAULT_CONFIG.snapshot_interval,
    ),
    motionHoldSeconds: pick(source.motion_hold, MOTION_HOLDS, DEFAULT_CONFIG.motion_hold),
    allowRecordingControl: source.allow_recording_control === true,
    language: LANGUAGES.includes(source.language) ? source.language : DEFAULT_CONFIG.language,
  };
}

/** What identifies the connections: a change of one of them means new clients. */
export const connectionKey = (config) =>
  JSON.stringify([config.agents.map((agent) => agent.id), config.username, config.password]);
