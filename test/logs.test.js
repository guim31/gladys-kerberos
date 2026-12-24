// The info level keeps the life of the integration only (start, agent or
// camera lost and back, user actions): nothing per reading, per state, per
// recording or per image, and a failure tried again and again is one line,
// then one when it ends. Never the password, never a token.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ADDRESSES, createAll, createWorld, twoAgents } from './helpers/world.js';

/** Capture what the SDK logger writes (console.log / console.error) at `info`. */
function captureLogs(t) {
  const lines = [];
  const previous = process.env.LOG_LEVEL;
  process.env.LOG_LEVEL = 'info';
  const keep = (...args) => lines.push(args.join(' '));
  t.mock.method(console, 'log', keep);
  t.mock.method(console, 'error', keep);
  t.mock.method(console, 'warn', keep);
  const restore = () => {
    process.env.LOG_LEVEL = previous;
    t.mock.restoreAll();
  };
  t.after(restore);
  return { lines, restore };
}

const count = (lines, text) => lines.filter((line) => line.includes(text)).length;

test('a normal cycle (motion, images, configuration, widget) writes nothing at info', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createAll(world);
  await world.hub.pollAll();
  const { lines, restore } = captureLogs(t);
  for (let round = 0; round < 3; round += 1) {
    world.server.at(ADDRESSES[0]).addEvent();
    world.advance(61000);
    await world.hub.pollAll();
    await world.hub.snapshotAll();
    await world.hub.refresh();
  }
  await world.fake.widgetGet('camera', {
    settings: { camera: world.fake.discoveredDevices[0].external_id },
  });
  await world.hub.idle();
  restore();
  assert.deepEqual(lines, []);
});

test('an agent down is one line, then one when it is back; never the password', async (t) => {
  const server = twoAgents();
  server.at(ADDRESSES[0]).password = 'secret-pass';
  const world = await createWorld({
    server,
    config: { agents: ADDRESSES[0], password: 'secret-pass' },
  });
  t.after(() => world.app.stop());
  await createAll(world);
  const { lines, restore } = captureLogs(t);
  server.at(ADDRESSES[0]).down = true;
  for (let round = 0; round < 5; round += 1) {
    world.advance(5000);
    await world.hub.pollAll();
  }
  server.at(ADDRESSES[0]).down = false;
  world.advance(5000);
  await world.hub.pollAll();
  await world.hub.idle();
  restore();
  assert.equal(count(lines, 'does not answer'), 1, lines.join('\n'));
  assert.equal(count(lines, 'answers again'), 1, lines.join('\n'));
  assert.ok(lines.every((line) => !line.includes('secret-pass') && !line.includes('test-token')));
});

test('a user action is one line', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createAll(world);
  const { lines, restore } = captureLogs(t);
  await world.fake.sceneAction('record_clip', {
    camera: world.fake.discoveredDevices[0].external_id,
  });
  restore();
  assert.equal(lines.length, 1, lines.join('\n'));
  assert.match(lines[0], /recording started by the user/);
});
