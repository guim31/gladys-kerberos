// -----------------------------------------------------------------------------
// What a Kerberos.io Agent becomes in Gladys: one camera device per agent (a
// Kerberos agent watches one camera), with:
//   - `image` (`camera/image`), pushed by the integration;
//   - `motion` (`motion-sensor/binary`): 1 when the agent starts a new motion
//     recording, back to 0 after the "motion hold" of the configuration;
//   - `last-recording` (`text/text`): date and time of the latest recording;
//   - `recordings` (`counter-sensor/integer`): recordings kept by the agent;
//   - `recording` (`switch/binary`): the agent records on motion. Read only
//     unless the user allows it in the configuration: turning a surveillance
//     camera's recordings off is never a toggle a voice assistant flips.
// Whether the agent answers and has an image from its camera is the device's
// transport badge (`local` / degraded / `unreachable`) and the "Camera
// offline" scene trigger, never `camera/enabled` (the user's privacy mode in
// Gladys 5.2+).
//
// Feature keys are forever: they are part of the external ids.
// -----------------------------------------------------------------------------

export const DEVICE_TYPE = 'agent';

export const FEATURE_KEYS = {
  IMAGE: 'image',
  MOTION: 'motion',
  LAST_RECORDING: 'last-recording',
  RECORDINGS: 'recordings',
  RECORDING: 'recording',
};

// Feature names, frozen when the user adds the device.
export const NAMES = {
  en: {
    camera: 'Kerberos camera',
    image: 'Image',
    motion: 'Motion',
    last_recording: 'Last recording',
    recordings: 'Recordings',
    recording: 'Motion recording',
    online: 'Camera online',
  },
  fr: {
    camera: 'Caméra Kerberos',
    image: 'Image',
    motion: 'Mouvement',
    last_recording: 'Dernier enregistrement',
    recordings: 'Enregistrements',
    recording: 'Enregistrement sur mouvement',
    online: 'Caméra en ligne',
  },
  de: {
    camera: 'Kerberos-Kamera',
    image: 'Bild',
    motion: 'Bewegung',
    last_recording: 'Letzte Aufnahme',
    recordings: 'Aufnahmen',
    recording: 'Aufnahme bei Bewegung',
    online: 'Kamera online',
  },
  es: {
    camera: 'Cámara Kerberos',
    image: 'Imagen',
    motion: 'Movimiento',
    last_recording: 'Última grabación',
    recordings: 'Grabaciones',
    recording: 'Grabación por movimiento',
    online: 'Cámara en línea',
  },
};

export const namesFor = (language) => NAMES[language] ?? NAMES.en;

/** The ids of one agent: its host and port (parseAgentUrl). */
export function deviceIds(gladys, agentId) {
  return gladys.externalIds(DEVICE_TYPE, agentId);
}

export function featureSpecs(language, allowRecordingControl) {
  const names = namesFor(language);
  return [
    {
      key: FEATURE_KEYS.IMAGE,
      category: 'camera',
      type: 'image',
      name: names.image,
      min: 0,
      max: 0,
      read_only: true,
      has_feedback: false,
      keep_history: false,
    },
    {
      key: FEATURE_KEYS.MOTION,
      category: 'motion-sensor',
      type: 'binary',
      name: names.motion,
      min: 0,
      max: 1,
      read_only: true,
      has_feedback: true,
      keep_history: true,
    },
    {
      key: FEATURE_KEYS.LAST_RECORDING,
      category: 'text',
      type: 'text',
      name: names.last_recording,
      min: 0,
      max: 0,
      read_only: true,
      has_feedback: false,
      keep_history: false,
    },
    {
      key: FEATURE_KEYS.RECORDINGS,
      category: 'counter-sensor',
      type: 'integer',
      name: names.recordings,
      min: 0,
      max: 1000000,
      read_only: true,
      has_feedback: false,
      keep_history: true,
    },
    {
      key: FEATURE_KEYS.RECORDING,
      category: 'switch',
      type: 'binary',
      name: names.recording,
      min: 0,
      max: 1,
      read_only: !allowRecordingControl,
      has_feedback: true,
      keep_history: true,
    },
  ];
}

/** The camera name in Kerberos, or "Kerberos camera 192.0.2.10:8080". */
export function deviceName(agent, language) {
  const name = String(agent.name ?? '').trim();
  return (name || `${namesFor(language).camera} ${agent.label}`).slice(0, 80);
}

/** @param {object} agent `{ id, label, name }` */
export function buildDevice(gladys, agent, config) {
  const ids = deviceIds(gladys, agent.id);
  return {
    name: deviceName(agent, config.language),
    external_id: ids.device,
    model: 'Kerberos.io Agent',
    // The container reads the agents at its own pace (poll interval): the
    // Gladys scheduler has no use here.
    should_poll: false,
    params: [{ name: 'KERBEROS_AGENT', value: agent.label }],
    features: featureSpecs(config.language, config.allowRecordingControl).map(
      ({ key, ...spec }) => ({ ...spec, external_id: ids.feature(key) }),
    ),
  };
}
