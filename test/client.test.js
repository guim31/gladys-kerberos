// The HTTP client and the configuration, against answers recorded on a real
// Kerberos.io Agent (v3.16.1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, parseAgentList } from '../src/config.js';
import { KerberosClient, normalizeAgentConfig, parseAgentUrl } from '../src/kerberos/client.js';
import { CONFIG, FRAME, FakeKerberos } from './helpers/fakeKerberos.js';

test('addresses: port 80 by default, ids from host and port, credentials refused', () => {
  assert.deepEqual(parseAgentUrl('192.0.2.10'), {
    id: '192-0-2-10-80',
    origin: 'http://192.0.2.10',
    basePath: '',
    label: '192.0.2.10',
  });
  assert.equal(parseAgentUrl('Cam.LAN:8081').id, 'cam-lan-8081');
  assert.equal(parseAgentUrl('https://agent.example/kerberos/').id, 'agent-example-443-kerberos');
  assert.equal(parseAgentUrl('https://agent.example/kerberos/').basePath, '/kerberos');
  assert.equal(parseAgentUrl('http://root:root@192.0.2.10'), null);
  assert.equal(parseAgentUrl('ftp://192.0.2.10'), null);
  assert.equal(parseAgentUrl(''), null);
});

test('the agent list: commas, spaces or lines, duplicates once, invalid entries kept apart', () => {
  const { agents, invalid } = parseAgentList(
    '192.0.2.10:8080, 192.0.2.10:8081\n192.0.2.10:8080; ftp://x',
  );
  assert.deepEqual(
    agents.map((agent) => agent.label),
    ['192.0.2.10:8080', '192.0.2.10:8081'],
  );
  assert.deepEqual(invalid, ['ftp://x']);
});

test('the configuration: Kerberos defaults for the login, French names, safe choices', () => {
  const config = normalizeConfig({});
  assert.equal(config.username, 'root');
  assert.equal(config.password, 'root');
  assert.equal(config.language, 'fr');
  assert.equal(config.pollSeconds, 5);
  assert.equal(config.snapshotSeconds, 60);
  assert.equal(config.motionHoldSeconds, 60);
  assert.equal(config.allowRecordingControl, false);
  assert.equal(normalizeConfig({ snapshot_interval: '0' }).snapshotSeconds, 0);
  assert.equal(normalizeConfig({ poll_interval: '7' }).pollSeconds, 5);
  assert.equal(normalizeConfig({ allow_recording_control: 'true' }).allowRecordingControl, false);
});

test('the recorded configuration: name, motion recordings on, not continuous', () => {
  assert.deepEqual(normalizeAgentConfig(CONFIG), {
    name: 'Entree',
    recordingEnabled: true,
    continuous: false,
    motionEnabled: true,
  });
  // The default name "agent" is no name.
  const unnamed = structuredClone(CONFIG);
  unnamed.config.friendly_name = '';
  assert.equal(normalizeAgentConfig(unnamed).name, '');
  assert.throws(() => normalizeAgentConfig({ data: 'x' }), /does not answer like a Kerberos Agent/);
});

function client(server, password = 'root') {
  return new KerberosClient({
    agent: parseAgentUrl('192.0.2.10:8080'),
    username: 'root',
    password,
    fetch: server.fetch,
    now: () => Date.parse('2026-12-24T10:52:00Z'),
  });
}

test('one login for many calls; the recorded dashboard and snapshot', async () => {
  const server = new FakeKerberos();
  const agent = server.add('192.0.2.10:8080');
  const kerberos = client(server);
  const dashboard = await kerberos.dashboard();
  assert.equal(dashboard.cameraOnline, true);
  assert.equal(dashboard.recordings, 5);
  assert.deepEqual(dashboard.events[0], {
    key: '2026/12/24/1798105832534-TESTAGENTKEY000000000000000000.mp4',
    timestamp: 1798105832,
  });
  assert.deepEqual(await kerberos.snapshot(), FRAME);
  assert.equal(await kerberos.health(), 'v3.16.1');
  assert.equal(agent.logins, 1);
});

test('a refused login is an auth error that never shows the password', async () => {
  const server = new FakeKerberos();
  server.add('192.0.2.10:8080', { password: 'right' });
  const error = await client(server, 'wrong-secret')
    .dashboard()
    .catch((err) => err);
  assert.equal(error.kind, 'auth');
  assert.equal(error.status, 401);
  assert.doesNotMatch(error.message, /wrong-secret/);
});

test('an agent down is a network error; no image is an error too', async () => {
  const server = new FakeKerberos();
  const agent = server.add('192.0.2.10:8080');
  agent.cameraOnline = false;
  await assert.rejects(client(server).snapshot(), /sent no JPEG image/);
  agent.down = true;
  await assert.rejects(client(server).dashboard(), (err) => err.kind === 'network');
});

test('record: 200 starts a recording, 503 is refused', async () => {
  const server = new FakeKerberos();
  const agent = server.add('192.0.2.10:8080');
  await client(server).record();
  agent.recordRefused = true;
  await assert.rejects(client(server).record(), (err) => err.kind === 'refused');
});
