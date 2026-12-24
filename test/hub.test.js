// The integration against simulated agents built from a real Kerberos.io
// Agent's answers: discovery, states, motion from new recordings, triggers,
// images, transports, commands and their failures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ADDRESSES, createAll, createWorld, twoAgents } from './helpers/world.js';
import { FRAME } from './helpers/fakeKerberos.js';

const feature = (device, key) => `${device.external_id}:${key}`;

test('one device per agent, named after the agent, with stable ids', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const devices = world.fake.discoveredDevices;
  assert.deepEqual(
    devices.map((device) => [device.name, device.external_id, device.should_poll]),
    [
      ['Entree', 'ext:test-integration:agent:192-0-2-10-8080', false],
      ['Jardin', 'ext:test-integration:agent:192-0-2-10-8081', false],
    ],
  );
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
});

test('an agent without a name is named after its address', async (t) => {
  const server = twoAgents();
  server.at(ADDRESSES[1]).config.friendly_name = '';
  const world = await createWorld({ server, config: { agents: ADDRESSES[1], language: 'fr' } });
  t.after(() => world.app.stop());
  assert.equal(world.fake.discoveredDevices[0].name, 'Caméra Kerberos 192.0.2.10:8081');
});

test('states are published once the device is added, recordings and last one included', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  assert.equal(world.fake.states.length, 0, 'nothing before the user adds a device');
  await createAll(world);
  const [entree] = world.fake.discoveredDevices;
  assert.equal(world.fake.lastState(feature(entree, 'motion')), 0);
  assert.equal(world.fake.lastState(feature(entree, 'recordings')), 5);
  assert.equal(world.fake.lastState(feature(entree, 'recording')), 1);
  // 1798105832 = 2026-12-24 10:50:32 in Paris.
  assert.equal(world.fake.lastState(feature(entree, 'last-recording')), '12/24, 10:50');
  assert.equal(world.fake.cameraImages.length, 2, 'one image per added camera');
  assert.deepEqual(
    world.fake.transports.map((entry) => entry.transport),
    ['local', 'local'],
  );
});

test('a new recording is motion: state, image, trigger; back to 0 after the hold', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createAll(world);
  const [entree] = world.fake.discoveredDevices;
  const images = world.fake.cameraImages.length;
  await world.hub.pollAll();
  assert.equal(world.fake.sceneEvents.length, 0, 'the recordings already there are no news');

  world.server.at(ADDRESSES[0]).addEvent();
  world.advance(5000);
  await world.hub.pollAll();
  assert.equal(world.fake.lastState(feature(entree, 'motion')), 1);
  assert.equal(world.fake.cameraImages.length, images + 1, 'the motion image, at once');
  assert.deepEqual(world.fake.sceneEvents, [
    {
      key: 'motion_detected',
      data: { camera: entree.external_id, camera_name: 'Entree', recorded_at: '12/24, 10:52' },
    },
  ]);
  assert.equal(world.fake.lastState(feature(entree, 'recordings')), 6);

  world.advance(30000);
  await world.hub.pollAll();
  assert.equal(world.fake.lastState(feature(entree, 'motion')), 1, 'held 60 s by default');
  world.advance(31000);
  await world.hub.pollAll();
  assert.equal(world.fake.lastState(feature(entree, 'motion')), 0);
  assert.equal(world.fake.sceneEvents.length, 1);
});

test('an agent not added in Gladys fires nothing', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  world.server.at(ADDRESSES[0]).addEvent();
  await world.hub.pollAll();
  assert.deepEqual(world.fake.sceneEvents, []);
  assert.deepEqual(world.fake.cameraImages, []);
});

test('continuous recording: a new slice is not motion', async (t) => {
  const server = twoAgents();
  server.at(ADDRESSES[0]).config.capture.continuous = 'true';
  const world = await createWorld({ server });
  t.after(() => world.app.stop());
  await createAll(world);
  server.at(ADDRESSES[0]).addEvent();
  await world.hub.pollAll();
  assert.deepEqual(world.fake.sceneEvents, []);
  assert.equal(world.fake.lastState(`${world.fake.discoveredDevices[0].external_id}:motion`), 0);
});

test('a clip recorded by the user is not motion, the next recording is', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createAll(world);
  const [entree] = world.fake.discoveredDevices;
  const ack = await world.fake.sceneAction('record_clip', { camera: entree.external_id });
  assert.equal(ack.success, true, JSON.stringify(ack.error));
  world.server.at(ADDRESSES[0]).addEvent(-10 + Math.round(world.clock.at / 1000 - 1798105832));
  world.advance(5000);
  await world.hub.pollAll();
  assert.deepEqual(world.fake.sceneEvents, []);
  world.server.at(ADDRESSES[0]).addEvent(90);
  world.advance(90000);
  await world.hub.pollAll();
  assert.equal(world.fake.sceneEvents.length, 1);
});

test('record_clip: a refused recording or an unknown camera fails in red', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createAll(world);
  const [entree] = world.fake.discoveredDevices;
  world.server.at(ADDRESSES[0]).recordRefused = true;
  const refused = await world.fake.sceneAction('record_clip', { camera: entree.external_id });
  assert.equal(refused.success, false);
  assert.match(refused.error.fr, /n'a pas démarré/);
  const unknown = await world.fake.sceneAction('record_clip', { camera: 'nope' });
  assert.equal(unknown.success, false);
  assert.match(unknown.error.fr, /n'est plus dans la configuration/);
});

test('an agent down: unreachable after two missed readings, one offline trigger, back', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createAll(world);
  const [entree] = world.fake.discoveredDevices;
  const agent = world.server.at(ADDRESSES[0]);
  agent.down = true;
  await world.hub.pollAll();
  assert.equal(world.fake.transports.at(-1).transport, 'local', 'one miss is no outage');
  world.advance(5000);
  await world.hub.pollAll();
  assert.deepEqual(world.fake.transports.at(-1), {
    device_external_id: entree.external_id,
    transport: 'unreachable',
  });
  assert.deepEqual(world.fake.connectionStatus, { connected: true }, 'the other agent answers');
  world.advance(31000);
  await world.hub.pollAll();
  world.advance(5000);
  await world.hub.pollAll();
  assert.deepEqual(world.fake.sceneEvents, [
    { key: 'camera_offline', data: { camera: entree.external_id, camera_name: 'Entree' } },
  ]);
  agent.down = false;
  agent.restart();
  world.advance(5000);
  await world.hub.pollAll();
  assert.deepEqual(world.fake.transports.at(-1), {
    device_external_id: entree.external_id,
    transport: 'local',
  });
});

test('a camera stream lost: degraded badge, offline trigger after 30 s', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createAll(world);
  const [entree] = world.fake.discoveredDevices;
  world.server.at(ADDRESSES[0]).cameraOnline = false;
  await world.hub.pollAll();
  const badge = world.fake.transports.at(-1);
  assert.equal(badge.device_external_id, entree.external_id);
  assert.equal(badge.transport, 'local');
  assert.equal(badge.degraded, true);
  assert.match(badge.message.fr, /ne reçoit plus d'image/);
  assert.deepEqual(world.fake.sceneEvents, []);
  world.advance(30000);
  await world.hub.pollAll();
  assert.equal(world.fake.sceneEvents.length, 1);
  assert.equal(world.fake.sceneEvents[0].key, 'camera_offline');
});

test('wrong password: the status names the agent, the check action fails in red', async (t) => {
  const server = twoAgents();
  server.at(ADDRESSES[1]).password = 'other';
  const world = await createWorld({ server });
  t.after(() => world.app.stop());
  assert.equal(world.fake.connectionStatus.connected, false);
  assert.match(
    world.fake.connectionStatus.message.en,
    /refuses the user name or password: 192\.0\.2\.10:8081/,
  );
  assert.equal(world.fake.discoveredDevices.length, 1);
  const ack = await world.fake.action('check', {});
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /1 agent\(s\) Kerberos sur 2 répondent/);
  assert.match(ack.error.fr, /192\.0\.2\.10:8081: identifiant ou mot de passe refusé/);
});

test('the check action reports every agent when all answer', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const ack = await world.fake.action('check', {});
  assert.equal(ack.success, true, JSON.stringify(ack.error));
  const text = ack.data?.message ?? ack.data;
  assert.match(text.en, /2 of 2 Kerberos agent\(s\) answer/);
  assert.match(
    text.en,
    /- Entree \(192\.0\.2\.10:8080\): version v3\.16\.1, camera online, 5 recording\(s\)/,
  );
});

test('no address, or an invalid one: the status says so', async (t) => {
  const empty = await createWorld({ config: {} });
  t.after(() => empty.app.stop());
  assert.match(empty.fake.connectionStatus.message.fr, /Saisissez l'adresse/);
  const failed = await empty.fake.action('check', {});
  assert.equal(failed.success, false);

  const invalid = await createWorld({ config: { agents: 'ftp://x, 192.0.2.10:8080' } });
  t.after(() => invalid.app.stop());
  assert.match(invalid.fake.connectionStatus.message.en, /Invalid agent address.*ftp:\/\/x/);
  assert.equal(invalid.fake.discoveredDevices.length, 1);
});

test('an expired token is renewed once, without a new error', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createAll(world);
  const agent = world.server.at(ADDRESSES[0]);
  const logins = agent.logins;
  agent.restart();
  await world.hub.pollAll();
  assert.equal(agent.logins, logins + 1);
  assert.equal(world.fake.transports.at(-1).transport, 'local');
});

test('the recording switch is read only unless allowed', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createAll(world);
  const [entree] = world.fake.discoveredDevices;
  const recording = entree.features.find((item) => item.external_id.endsWith(':recording'));
  assert.equal(recording.read_only, true);
  const ack = await world.fake.sceneAction('set_recording', { command: 'off' });
  assert.equal(ack.success, false);
  assert.match(ack.error.en, /disabled: enable it in the integration configuration/);
  assert.equal(world.server.at(ADDRESSES[0]).posts.length, 0);
  const set = await world.fake.setValue(entree, recording, 0);
  assert.equal(set.success, false);
});

test('allowed: recordings off and on, the whole configuration written back', async (t) => {
  const world = await createWorld({
    config: { agents: ADDRESSES.join(','), allow_recording_control: true },
  });
  t.after(() => world.app.stop());
  await createAll(world);
  const [entree] = world.fake.discoveredDevices;
  const recording = entree.features.find((item) => item.external_id.endsWith(':recording'));
  assert.equal(recording.read_only, false);
  const off = await world.fake.sceneAction('set_recording', { command: 'off' });
  assert.equal(off.success, true, JSON.stringify(off.error));
  assert.deepEqual(off.data.outputs, { cameras: 2 });
  const agent = world.server.at(ADDRESSES[0]);
  assert.equal(agent.posts.length, 1);
  assert.equal(agent.posts[0].capture.recording, 'false');
  assert.equal(agent.posts[0].friendly_name, 'Entree', 'every other setting kept');
  assert.equal(agent.posts[0].capture.ipcamera.rtsp, 'rtsp://192.0.2.50:554/stream');
  assert.equal(world.fake.lastState(feature(entree, 'recording')), 0);
  const on = await world.fake.setValue(entree, recording, 1);
  assert.equal(on.success, true);
  assert.equal(world.fake.lastState(feature(entree, 'recording')), 1);
});

test('a recording setting forced by the environment is reported, in red', async (t) => {
  const server = twoAgents();
  server.at(ADDRESSES[0]).envRecording = 'true';
  const world = await createWorld({
    server,
    config: { agents: ADDRESSES[0], allow_recording_control: true },
  });
  t.after(() => world.app.stop());
  await createAll(world);
  const [entree] = world.fake.discoveredDevices;
  const ack = await world.fake.sceneAction('set_recording', {
    camera: entree.external_id,
    command: 'off',
  });
  assert.equal(ack.success, false);
  assert.match(ack.error.en, /AGENT_CAPTURE_RECORDING/);
  assert.equal(world.fake.lastState(feature(entree, 'recording')), 1);
});

test('onGetImage answers a fresh JPEG; a camera without image fails', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createAll(world);
  const [entree, jardin] = world.fake.discoveredDevices;
  const ack = await world.fake.getImage(entree);
  assert.equal(ack.success, true);
  assert.equal(ack.data.image, `image/jpg;base64,${FRAME.toString('base64')}`);
  world.server.at(ADDRESSES[1]).cameraOnline = false;
  // The last image is served while the camera has none.
  assert.equal((await world.fake.getImage(jardin)).success, true);
});

test('the periodic images skip a camera without stream, and respect the spacing', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createAll(world);
  const before = world.fake.cameraImages.length;
  await world.hub.snapshotAll();
  assert.equal(world.fake.cameraImages.length, before, 'under 5 s since the last one');
  world.advance(60000);
  world.server.at(ADDRESSES[1]).cameraOnline = false;
  await world.hub.pollAll();
  await world.hub.snapshotAll();
  assert.equal(world.fake.cameraImages.length, before + 1);
});

test('the language of the last recording follows the configuration', async (t) => {
  const world = await createWorld({ config: { agents: ADDRESSES[0], language: 'de' } });
  t.after(() => world.app.stop());
  await createAll(world);
  const [entree] = world.fake.discoveredDevices;
  assert.equal(world.fake.lastState(feature(entree, 'last-recording')), '24.12., 10:50');
  assert.equal(entree.features[2].name, 'Letzte Aufnahme');
});

test('a configuration change re-reads the agents and drops the removed one', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await world.fake.configUpdated({ agents: ADDRESSES[1], language: 'en' });
  await world.hub.idle();
  assert.deepEqual(
    world.fake.discoveredDevices.map((device) => device.name),
    ['Jardin'],
  );
});

test('a new agent without any recording: its very first recording is motion', async (t) => {
  const server = twoAgents();
  const agent = server.at(ADDRESSES[0]);
  agent.events = [];
  agent.recordings = 0;
  const world = await createWorld({ server, config: { agents: ADDRESSES[0] } });
  t.after(() => world.app.stop());
  await createAll(world);
  agent.events = [{ key: '2026/12/24/1798109520000-x.mp4', timestamp: '1798109520' }];
  await world.hub.pollAll();
  assert.equal(world.fake.sceneEvents.length, 1);
  assert.equal(world.fake.sceneEvents[0].key, 'motion_detected');
});

test('an older answer arriving last never brings back an older recording', async (t) => {
  const world = await createWorld({ config: { agents: ADDRESSES[0] } });
  t.after(() => world.app.stop());
  await createAll(world);
  const agent = world.server.at(ADDRESSES[0]);
  agent.addEvent();
  await world.hub.pollAll();
  assert.equal(world.fake.sceneEvents.length, 1);
  // A stale list (the recording not there yet), then the current one again.
  const current = agent.events;
  agent.events = current.slice(1);
  await world.hub.pollAll();
  agent.events = current;
  await world.hub.pollAll();
  assert.equal(world.fake.sceneEvents.length, 1);
});

test('readings of one agent are never doubled', async (t) => {
  const world = await createWorld({ config: { agents: ADDRESSES[0] } });
  t.after(() => world.app.stop());
  const [agent] = world.hub.agents.values();
  const first = world.hub.readAgent(agent, { withConfig: false });
  assert.equal(world.hub.readAgent(agent, { withConfig: false }), first);
  await first;
});

test('a clip is refused in red when the agent would record nothing', async (t) => {
  const server = twoAgents();
  server.at(ADDRESSES[0]).config.capture.recording = 'false';
  server.at(ADDRESSES[1]).config.capture.continuous = 'true';
  const world = await createWorld({ server });
  t.after(() => world.app.stop());
  await createAll(world);
  const [entree, jardin] = world.fake.discoveredDevices;
  const off = await world.fake.sceneAction('record_clip', { camera: entree.external_id });
  assert.equal(off.success, false);
  assert.match(off.error.en, /recordings off/);
  const continuous = await world.fake.sceneAction('record_clip', { camera: jardin.external_id });
  assert.equal(continuous.success, false);
  assert.match(continuous.error.fr, /en continu/);
});

test('recordings already in the state asked for: nothing written', async (t) => {
  const world = await createWorld({
    config: { agents: ADDRESSES[0], allow_recording_control: true },
  });
  t.after(() => world.app.stop());
  await createAll(world);
  const ack = await world.fake.sceneAction('set_recording', { command: 'on' });
  assert.equal(ack.success, true);
  assert.equal(world.server.at(ADDRESSES[0]).posts.length, 0);
});

test('a camera sending no frame: the image request fails in four languages', async (t) => {
  const world = await createWorld({ config: { agents: ADDRESSES[0] } });
  t.after(() => world.app.stop());
  const [device] = world.fake.discoveredDevices;
  world.server.at(ADDRESSES[0]).cameraOnline = false;
  const ack = await world.fake.getImage(device);
  assert.equal(ack.success, false);
  assert.match(ack.error.de, /kein Bild von der Kamera/);
});

test('with a 30 s motion check, a clip read 25 s later is still not motion', async (t) => {
  const world = await createWorld({ config: { agents: ADDRESSES[0], poll_interval: '30' } });
  t.after(() => world.app.stop());
  await createAll(world);
  const [entree] = world.fake.discoveredDevices;
  const ack = await world.fake.sceneAction('record_clip', { camera: entree.external_id });
  assert.equal(ack.success, true);
  world.server.at(ADDRESSES[0]).addEvent();
  world.advance(25000);
  await world.hub.pollAll();
  assert.deepEqual(world.fake.sceneEvents, []);
});
