// The dashboard widget: content within the core's vocabulary and budget,
// image served by key, buttons and their failures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent, validateWidgetImage } from '@gladysassistant/integration-sdk';
import { ACTIONS, imageKey } from '../src/widgets.js';
import { ADDRESSES, createAll, createWorld } from './helpers/world.js';

const settingsOf = (world, extra = {}) => ({
  camera: world.fake.discoveredDevices[0].external_id,
  ...extra,
});

test('the widget shows the image, the state and the buttons, within the budget', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createAll(world);
  const ack = await world.fake.widgetGet('camera', { settings: settingsOf(world), language: 'fr' });
  assert.equal(ack.success, true, JSON.stringify(ack.error));
  const { content } = ack.data;
  assert.deepEqual(validateWidgetContent(content), []);
  const types = content.components.map((item) => item.type);
  assert.deepEqual(types, ['text', 'image', 'status', 'button', 'button']);
  const status = content.components.find((item) => item.type === 'status');
  assert.deepEqual(
    status.items.map((item) => [item.label, item.value]),
    [
      ['Caméra en ligne', 'En ligne'],
      ['Mouvement', 'Aucun'],
      ['Dernier enregistrement', '24/12 10:50'],
      ['Enregistrement sur mouvement', 'Activé'],
    ],
  );
  const image = content.components.find((item) => item.type === 'image');
  const served = await world.fake.widgetGetImage(image.key);
  assert.equal(served.success, true);
  assert.deepEqual(validateWidgetImage(served.data.image), []);
});

test('the buttons can be hidden; the recording button needs the option', async (t) => {
  const world = await createWorld({
    config: { agents: ADDRESSES[0], allow_recording_control: true },
  });
  t.after(() => world.app.stop());
  await createAll(world);
  const shown = await world.fake.widgetGet('camera', { settings: settingsOf(world) });
  const buttons = shown.data.content.components.filter((item) => item.type === 'button');
  assert.deepEqual(
    buttons.map((item) => item.action.key),
    [ACTIONS.RECORD, ACTIONS.REFRESH, ACTIONS.RECORDING_OFF],
  );
  assert.equal(buttons[2].action.confirm, true, 'stopping the recordings asks first');
  const hidden = await world.fake.widgetGet('camera', {
    settings: settingsOf(world, { show_buttons: false }),
  });
  assert.equal(hidden.data.content.components.filter((item) => item.type === 'button').length, 0);
});

test('widget actions: success in green, failures in red', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createAll(world);
  const settings = settingsOf(world);
  const record = await world.fake.widgetAction('camera', ACTIONS.RECORD, {}, { settings });
  assert.equal(record.success, true);
  const off = await world.fake.widgetAction('camera', ACTIONS.RECORDING_OFF, {}, { settings });
  assert.equal(off.success, false);
  assert.match(off.error.fr, /autorisez-le/);
  world.server.at(ADDRESSES[0]).down = true;
  const refresh = await world.fake.widgetAction('camera', ACTIONS.REFRESH, {}, { settings });
  assert.equal(refresh.success, false);
  assert.match(refresh.error.en, /does not answer/);
});

test('no camera chosen, or one removed from the configuration: a message', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const pick = await world.fake.widgetGet('camera', { settings: {}, language: 'de' });
  assert.match(pick.data.content.components[0].text, /Wähle/);
  const gone = await world.fake.widgetGet('camera', { settings: { camera: 'nope' } });
  assert.match(gone.data.content.components[0].text, /no longer in the integration configuration/);
});

test('image keys change with every image and stay short, whatever the address', async (t) => {
  const long = `${'a'.repeat(70)}.example`;
  const world = await createWorld({ config: { agents: ADDRESSES[0] } });
  t.after(() => world.app.stop());
  const [agent] = world.hub.agents.values();
  agent.id = `${long}-443`;
  agent.image = { jpeg: Buffer.alloc(1), at: 1 };
  agent.imageSeq = 1;
  const first = imageKey(agent);
  agent.imageSeq = 2;
  const second = imageKey(agent);
  assert.notEqual(first, second);
  assert.match(first, /^[a-z0-9][a-z0-9-]{0,63}$/);
  agent.imageSeq = 1;
  agent.image.at = 2;
  assert.notEqual(imageKey(agent), first, 'a restart does not serve the previous images');
});
