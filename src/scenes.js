// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`, Gladys 5.1+).
//
// What they add to "Control a device":
//   - `record_clip`: a recording now on one camera (e.g. when a door opens),
//     harmless, always available. It is not motion: it fires no trigger.
//   - `set_recording`: motion recordings on or off, on one camera or every
//     camera added in Gladys (e.g. off when someone is home). Refused unless
//     the user allowed it in the configuration.
// Every failure throws an ActionFailure: the scene logs it in red.
// -----------------------------------------------------------------------------

import { ACTION_TEXT, ActionFailure } from './texts.js';

export const RECORDING_COMMANDS = { on: true, off: false };

async function recordClip(hub, { fields }) {
  await hub.record(hub.require(fields?.camera));
}

async function setRecording(hub, { fields }) {
  const on = RECORDING_COMMANDS[fields?.command];
  if (on === undefined) {
    throw new Error(`Unknown command "${fields?.command}": on or off`);
  }
  if (!hub.config.allowRecordingControl) {
    throw new ActionFailure(ACTION_TEXT.controlDisabled);
  }
  // "Every camera": those added in Gladys; one left out is not the user's to change here.
  const agents = fields?.camera ? [hub.require(fields.camera)] : hub.createdAgents();
  if (agents.length === 0) {
    throw new ActionFailure(ACTION_TEXT.noCamera);
  }
  const results = await Promise.allSettled(agents.map((agent) => hub.setRecording(agent, on)));
  const failed = results.find((result) => result.status === 'rejected');
  if (failed) {
    throw failed.reason;
  }
  return { cameras: agents.length };
}

export const SCENE_ACTIONS = {
  record_clip: recordClip,
  set_recording: setRecording,
};
