// -----------------------------------------------------------------------------
// HTTP client of one Kerberos.io Agent (one camera), its REST API on port 80
// by default. What the integration uses:
//   POST /api/login                  { username, password } -> JWT (24 h)
//   GET  /api/dashboard              camera online, recording count, 5 latest recordings
//   GET  /api/config                 the configuration (name, recording, continuous)
//   POST /api/config                 the whole configuration back (restarts the capture)
//   GET  /api/camera/snapshot/jpeg   one JPEG frame, at the agent's base width
//   POST /api/camera/record          starts a recording now
//   GET  /health                     no login: version, stream connected (3.16+)
//
// Found on a real agent (v3.16.1, see CLAUDE.md): a wrong password answers
// 401 `{ code, message }`; a request without token, 401 too; POST /api/config
// answers 200 "Reconfiguring" even when the agent could not save the file.
//
// Errors carry a `kind`: `network` (no answer), `auth` (login refused),
// `refused` (the agent said no), `http` (anything else).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'kerberos-api' });

export const REQUEST_TIMEOUT_MS = 8000;
// Gladys waits 15 s for an image: a cached login and the snapshot must fit.
// The agent waits for the next keyframe of the stream (some cameras send one
// every 8 s or so).
export const SNAPSHOT_TIMEOUT_MS = 7000;
export const DEFAULT_PORT = 80;
const MAX_JSON_BYTES = 4 * 1024 * 1024;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
// A token is renewed this long before the expiry the agent announced.
const TOKEN_MARGIN_MS = 10 * 60 * 1000;

export class KerberosError extends Error {
  constructor(message, { kind = 'http', status } = {}) {
    super(message);
    this.name = 'KerberosError';
    this.kind = kind;
    this.status = status;
  }
}

/**
 * One address typed by the user: `192.0.2.10`, `cam.lan:8081`,
 * `https://agent.example/`… Resolves to `{ id, origin, basePath, label }`, or
 * null. Without a scheme nor a port, the agent's own port (80) is used.
 * Credentials in the address are refused: they go in their own fields.
 * `id` is the stable identifier of the agent in Gladys (host and port).
 */
export function parseAgentUrl(text) {
  const raw = String(text ?? '').trim();
  if (!raw) {
    return null;
  }
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw);
  let url;
  try {
    url = new URL(hasScheme ? raw : `http://${raw}`);
  } catch {
    return null;
  }
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    !url.hostname
  ) {
    return null;
  }
  const port = url.port || (url.protocol === 'https:' ? '443' : String(DEFAULT_PORT));
  const basePath = url.pathname.replace(/\/+$/, '');
  const id = `${url.hostname}-${port}${basePath}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const label = `${url.hostname}${url.port ? `:${url.port}` : ''}${basePath}`;
  return { id, origin: url.origin, basePath, label };
}

const isJpeg = (buffer) => buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8;

async function readLimited(response, limit) {
  const length = Number(response.headers.get('content-length'));
  if (Number.isFinite(length) && length > limit) {
    await response.body?.cancel().catch(() => {});
    throw new KerberosError(`Answer too large (${length} bytes)`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length > limit) {
    throw new KerberosError(`Answer too large (${buffer.length} bytes)`);
  }
  return buffer;
}

/** One recording of /api/dashboard or /api/latest-events. */
export function normalizeEvent(event) {
  const timestamp = Number(event?.timestamp);
  return {
    key: String(event?.key ?? ''),
    // Seconds: the start of the recording (pre-recording included).
    timestamp: Number.isFinite(timestamp) ? timestamp : null,
  };
}

/** The part of /api/config the integration reads. */
export function normalizeAgentConfig(body) {
  const config = body?.config;
  if (!config || typeof config !== 'object' || !config.capture) {
    throw new KerberosError('This server does not answer like a Kerberos Agent (no "config")');
  }
  const name = [config.friendly_name, config.name]
    .map((item) => String(item ?? '').trim())
    .find((item) => item && item !== 'agent');
  return {
    name: name ?? '',
    recordingEnabled: config.capture.recording !== 'false',
    continuous: config.capture.continuous === 'true',
    motionEnabled: config.capture.motion !== 'false',
  };
}

export class KerberosClient {
  /**
   * @param {object} options
   * @param {object} options.agent an address parsed by parseAgentUrl
   * @param {string} options.username
   * @param {string} options.password
   * @param {Function} [options.fetch] fetch (tests replace it)
   * @param {Function} [options.now] clock in ms (tests replace it)
   */
  constructor({ agent, username, password, fetch = globalThis.fetch, now = Date.now }) {
    this.agent = agent;
    this.username = username;
    this.password = password;
    this.fetch = fetch;
    this.now = now;
    this.token = null;
    this.tokenUntil = 0;
    this.version = null;
  }

  /** The address, for messages and logs (never with credentials). */
  get label() {
    return this.agent.label;
  }

  async request(path, { method = 'GET', body, auth = true, timeout = REQUEST_TIMEOUT_MS } = {}) {
    // The method and path only: never the token nor the password.
    logger.debug(`${method} ${this.label} ${path}`);
    const headers = {};
    if (body !== undefined) {
      headers['content-type'] = 'application/json';
    }
    if (auth) {
      headers.authorization = `Bearer ${await this.login()}`;
    }
    let response;
    try {
      response = await this.fetch(`${this.agent.origin}${this.agent.basePath}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: 'manual',
        signal: AbortSignal.timeout(timeout),
      });
    } catch (err) {
      const reason = err?.name === 'TimeoutError' ? 'timeout' : (err?.cause?.code ?? err?.message);
      throw new KerberosError(`${this.label} does not answer (${reason})`, { kind: 'network' });
    }
    if (response.status === 401 || response.status === 403) {
      await response.body?.cancel().catch(() => {});
      throw new KerberosError(`${this.label} refuses the login (HTTP ${response.status})`, {
        kind: 'auth',
        status: response.status,
      });
    }
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new KerberosError(
        `${this.label} answered HTTP ${response.status} to ${path}${detail(text)}`,
        { kind: response.status === 503 ? 'refused' : 'http', status: response.status },
      );
    }
    return response;
  }

  async json(path, options) {
    const response = await this.request(path, options);
    const buffer = await readLimited(response, MAX_JSON_BYTES);
    let body;
    try {
      body = JSON.parse(buffer.toString('utf8'));
    } catch {
      throw new KerberosError(`${this.label} answered something else than JSON to ${path}`);
    }
    if (!body || typeof body !== 'object') {
      throw new KerberosError(`${this.label} answered something else than JSON to ${path}`);
    }
    return body;
  }

  /** A JWT, from the cache or a new login. */
  async login() {
    if (this.token && this.now() < this.tokenUntil) {
      return this.token;
    }
    this.token = null;
    const body = await this.json('/api/login', {
      method: 'POST',
      auth: false,
      body: { username: this.username, password: this.password },
    });
    if (typeof body.token !== 'string' || !body.token) {
      throw new KerberosError(`${this.label} does not answer like a Kerberos Agent (no token)`);
    }
    const expire = Date.parse(body.expire);
    const until = Number.isFinite(expire) ? expire - TOKEN_MARGIN_MS : 0;
    // A clock skew between the agent and Gladys: keep the token one hour at least.
    this.tokenUntil = Math.max(until, this.now() + 60 * 60 * 1000);
    this.token = body.token;
    return this.token;
  }

  /** An API call; a token the agent no longer accepts (restarted) is renewed once. */
  async api(path, options) {
    try {
      return await this.json(path, options);
    } catch (err) {
      if (err.kind !== 'auth' || !this.token) {
        throw err;
      }
      this.token = null;
      return this.json(path, options);
    }
  }

  async dashboard() {
    const body = await this.api('/api/dashboard');
    if (typeof body.cameraOnline !== 'boolean') {
      throw new KerberosError(
        `${this.label} does not answer like a Kerberos Agent (no "cameraOnline")`,
      );
    }
    const events = (Array.isArray(body.latestEvents) ? body.latestEvents : [])
      .map(normalizeEvent)
      .filter((event) => event.key && event.timestamp !== null);
    return {
      cameraOnline: body.cameraOnline,
      recordings: Number.isInteger(body.numberOfRecordings) ? body.numberOfRecordings : null,
      events,
    };
  }

  async config() {
    return normalizeAgentConfig(await this.api('/api/config'));
  }

  /** The agent version, from /health (Kerberos Agent 3.16+), or null. */
  async health() {
    try {
      const body = await this.json('/health', { auth: false });
      const version = body?.metadata?.applicationVersion;
      this.version = typeof version === 'string' && version ? version : null;
    } catch (err) {
      if (err.kind === 'network') {
        throw err;
      }
      this.version = null;
    }
    return this.version;
  }

  /**
   * Turns the motion recordings on or off: the configuration is read, changed
   * and written back whole, as the agent's own web interface does. The agent
   * then restarts its capture for a few seconds. Resolves false when nothing
   * had to change.
   */
  async setRecording(on) {
    const body = await this.api('/api/config');
    if (!body?.config?.capture) {
      throw new KerberosError(`${this.label} does not answer like a Kerberos Agent (no "config")`);
    }
    if ((body.config.capture.recording !== 'false') === on) {
      // Already so: no write, no capture restart.
      return false;
    }
    const config = structuredClone(body.config);
    config.capture.recording = on ? 'true' : 'false';
    await this.api('/api/config', { method: 'POST', body: config });
    return true;
  }

  /** Starts a recording now (the agent's "Record" button). */
  async record() {
    const body = await this.api('/api/camera/record', { method: 'POST', body: {} });
    if (body.recording !== true) {
      throw new KerberosError(`${this.label} did not start a recording`, { kind: 'refused' });
    }
  }

  /** One JPEG frame, at the agent's base width (640 px by default). */
  async snapshot() {
    let response;
    try {
      response = await this.request('/api/camera/snapshot/jpeg', {
        timeout: SNAPSHOT_TIMEOUT_MS,
      });
    } catch (err) {
      if (err.kind !== 'auth' || !this.token) {
        throw err;
      }
      this.token = null;
      response = await this.request('/api/camera/snapshot/jpeg', {
        timeout: SNAPSHOT_TIMEOUT_MS,
      });
    }
    const buffer = await readLimited(response, MAX_IMAGE_BYTES);
    if (!isJpeg(buffer)) {
      throw new KerberosError(`${this.label} sent no JPEG image (no frame from the camera yet?)`, {
        kind: 'noImage',
      });
    }
    return buffer;
  }
}

/** The message of an error body, short and on one line. */
function detail(text) {
  let message = '';
  try {
    const body = JSON.parse(text);
    message = [body?.message, body?.error, body?.data].find((item) => typeof item === 'string');
  } catch {
    // Not JSON: no detail.
  }
  const clean = String(message ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
  return clean ? `: ${clean}` : '';
}
