// -----------------------------------------------------------------------------
// Simulated Kerberos.io Agents behind the `fetch` seam, built from the answers
// recorded on a real agent (v3.16.1, test/fixtures/kerberos): login and its
// 401, dashboard, configuration read and write, snapshot, record.
// One FakeKerberos serves several agents, keyed by origin.
// -----------------------------------------------------------------------------

import { readFileSync } from 'node:fs';

const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`../fixtures/kerberos/${name}`, import.meta.url), 'utf8'));

export const DASHBOARD = fixture('dashboard.json');
export const CONFIG = fixture('config.json');
export const HEALTH = fixture('health.json');
export const LOGIN = fixture('login.json');
export const LOGIN_REFUSED = fixture('login-refused.json');
export const FRAME = readFileSync(new URL('../fixtures/kerberos/frame.jpg', import.meta.url));

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export class FakeAgent {
  constructor({ name = 'Entree', password = 'root' } = {}) {
    this.password = password;
    this.down = false;
    this.cameraOnline = true;
    this.config = structuredClone(CONFIG.config);
    this.config.friendly_name = name;
    this.events = structuredClone(DASHBOARD.latestEvents);
    this.recordings = DASHBOARD.numberOfRecordings;
    // AGENT_CAPTURE_RECORDING in the environment: a saved value does not stick.
    this.envRecording = null;
    this.recordRefused = false;
    this.jpeg = FRAME;
    this.tokens = new Set();
    this.serial = 0;
    this.logins = 0;
    this.posts = [];
  }

  /** A new recording, `seconds` after the newest one (timestamp in seconds). */
  addEvent(seconds = 90) {
    const latest = Number(this.events[0]?.timestamp ?? 1798105832);
    const timestamp = latest + seconds;
    this.events.unshift({
      ...DASHBOARD.latestEvents[0],
      key: `2026/12/24/${timestamp}000-${this.config.key}.mp4`,
      timestamp: String(timestamp),
    });
    this.events = this.events.slice(0, 5);
    this.recordings += 1;
    return timestamp;
  }

  /** The agent restarted: its tokens are no longer valid. */
  restart() {
    this.tokens.clear();
  }

  handle(path, init) {
    if (this.down) {
      throw new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } });
    }
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(init.body) : null;
    if (path === '/health') {
      return json(200, HEALTH);
    }
    if (path === '/api/login' && method === 'POST') {
      this.logins += 1;
      if (body?.username !== 'root' || body?.password !== this.password) {
        return json(401, LOGIN_REFUSED);
      }
      this.serial += 1;
      const token = `test-token-${this.serial}`;
      this.tokens.add(token);
      return json(200, { ...LOGIN, token });
    }
    const token = String(init?.headers?.authorization ?? '').replace(/^Bearer /, '');
    if (!this.tokens.has(token)) {
      return json(401, { code: 401, message: 'cookie token is empty' });
    }
    if (path === '/api/dashboard') {
      return json(200, {
        ...DASHBOARD,
        cameraOnline: this.cameraOnline,
        numberOfRecordings: this.recordings,
        latestEvents: this.events,
      });
    }
    if (path === '/api/config' && method === 'GET') {
      return json(200, { ...CONFIG, config: this.config, custom: this.config });
    }
    if (path === '/api/config' && method === 'POST') {
      this.posts.push(body);
      this.config = body;
      if (this.envRecording !== null) {
        this.config.capture.recording = this.envRecording;
      }
      return json(200, { data: '☄ Reconfiguring' });
    }
    if (path === '/api/camera/record' && method === 'POST') {
      if (this.recordRefused) {
        return json(503, {
          recording: false,
          error: 'camera is restarting or recording queue is full',
        });
      }
      return json(200, { recording: true });
    }
    if (path === '/api/camera/snapshot/jpeg') {
      return new Response(this.cameraOnline ? this.jpeg : Buffer.alloc(0), {
        status: 200,
        headers: { 'content-type': 'image/jpeg' },
      });
    }
    return json(404, { message: 'not found' });
  }
}

export class FakeKerberos {
  constructor() {
    this.agents = new Map();
    this.fetch = async (url, init) => {
      const { origin, pathname } = new URL(url);
      const agent = this.agents.get(origin);
      if (!agent) {
        throw new TypeError('fetch failed', { cause: { code: 'EHOSTUNREACH' } });
      }
      return agent.handle(pathname, init);
    };
  }

  /** Adds an agent at `http://<address>`. */
  add(address, options) {
    const agent = new FakeAgent(options);
    this.agents.set(new URL(`http://${address}`).origin, agent);
    return agent;
  }

  at(address) {
    return this.agents.get(new URL(`http://${address}`).origin);
  }
}
