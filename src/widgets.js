// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`, Gladys 5.1+): `camera`.
//
// The Gladys camera box shows the image only. This widget adds what the
// Kerberos agent knows: whether its camera is online, motion, the latest
// recording, whether it records on motion, and buttons to record a clip,
// bring a new image and (when allowed in the configuration) turn the motion
// recordings on or off. The buttons can be hidden (`show_buttons`).
//
// Budget (8 components, 2 texts, 4 buttons): a caption, the image, one status
// list, three buttons at most.
// -----------------------------------------------------------------------------

import { createHash } from 'node:crypto';
import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { namesFor } from './devices.js';
import { WIDGET_KEY, formatRecordingTime } from './hub.js';
import { ACTION_TEXT, ActionFailure, failureOf } from './texts.js';

// Numbered: the core drops a button whose action key is already taken.
export const ACTIONS = {
  RECORD: 'record_1',
  REFRESH: 'refresh_1',
  RECORDING_ON: 'recording_on_1',
  RECORDING_OFF: 'recording_off_1',
};

export const TEXT = {
  pick: {
    en: 'Choose a camera in the settings of this widget.',
    fr: 'Choisissez une caméra dans les réglages de ce widget.',
    de: 'Wähle in den Einstellungen dieses Widgets eine Kamera aus.',
    es: 'Elija una cámara en la configuración de este widget.',
  },
  unknown: {
    en: 'This camera is no longer in the integration configuration.',
    fr: "Cette caméra n'est plus dans la configuration de l'intégration.",
    de: 'Diese Kamera ist nicht mehr in der Konfiguration der Integration.',
    es: 'Esta cámara ya no está en la configuración de la integración.',
  },
  imageAt: { en: 'Image', fr: 'Image', de: 'Bild', es: 'Imagen' },
  noImage: {
    en: 'No image yet',
    fr: 'Pas encore d’image',
    de: 'Noch kein Bild',
    es: 'Aún no hay imagen',
  },
  unreachable: {
    en: 'agent unreachable',
    fr: 'agent injoignable',
    de: 'Agent nicht erreichbar',
    es: 'agente inaccesible',
  },
  online: { en: 'Online', fr: 'En ligne', de: 'Online', es: 'En línea' },
  offline: { en: 'Offline', fr: 'Hors ligne', de: 'Offline', es: 'Sin conexión' },
  detected: { en: 'Detected', fr: 'Détecté', de: 'Erkannt', es: 'Detectado' },
  none: { en: 'None', fr: 'Aucun', de: 'Keine', es: 'Ninguno' },
  on: { en: 'On', fr: 'Activé', de: 'An', es: 'Activado' },
  off: { en: 'Off', fr: 'Désactivé', de: 'Aus', es: 'Desactivado' },
  continuous: { en: 'Continuous', fr: 'Continu', de: 'Dauerhaft', es: 'Continuo' },
  record: { en: 'Record a clip', fr: 'Enregistrer', de: 'Clip aufnehmen', es: 'Grabar' },
  refresh: { en: 'New image', fr: 'Nouvelle image', de: 'Neues Bild', es: 'Nueva imagen' },
  recordingOn: {
    en: 'Record on motion',
    fr: 'Enregistrer si mouvement',
    de: 'Bei Bewegung aufnehmen',
    es: 'Grabar con movimiento',
  },
  recordingOff: {
    en: 'Stop motion recording',
    fr: 'Ne plus enregistrer',
    de: 'Nicht mehr aufnehmen',
    es: 'Dejar de grabar',
  },
};

const t = (text, language) => text[language] ?? text.en;

// The core caches an image one hour by key: the key changes with every image,
// across restarts too (capture time), and stays short whatever the address.
export const imageKey = (agent) =>
  `cam-${createHash('sha1').update(agent.id).digest('hex').slice(0, 10)}-${agent.image.at.toString(36)}-${agent.imageSeq.toString(36)}`;

// The core refuses a widget image over 300 KB.
const MAX_WIDGET_IMAGE_BYTES = 300 * 1024;

function message(text, language) {
  return {
    ttl_seconds: 60,
    components: [{ type: 'text', variant: 'body', text: t(text, language) }],
  };
}

function timeOf(at, language) {
  return new Intl.DateTimeFormat(language, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(at));
}

const button = (label, icon, key, confirm = false) => ({
  type: 'button',
  label,
  icon,
  style: 'secondary',
  action: confirm ? { key, confirm: true } : { key },
});

async function get(hub, { settings, language = 'en' }) {
  const agent = settings?.camera ? hub.resolveDevice(settings.camera) : null;
  if (!agent) {
    return message(settings?.camera ? TEXT.unknown : TEXT.pick, language);
  }
  if (!agent.image && agent.problem === null && agent.cameraOnline) {
    // The first look at this camera: a snapshot answers in well under a second.
    await hub.grab(agent).catch(() => {});
  }
  const names = namesFor(language);
  const caption = [
    agent.image
      ? `${t(TEXT.imageAt, language)} ${timeOf(agent.image.at, language)}`
      : t(TEXT.noImage, language),
  ];
  if (agent.problem !== null) {
    caption.push(t(TEXT.unreachable, language));
  }
  const components = [{ type: 'text', variant: 'caption', text: caption.join(' · ') }];
  if (agent.image) {
    components.push({
      type: 'image',
      key: imageKey(agent),
      alt: hub.displayName(agent),
      fit: 'contain',
    });
  }
  const online = agent.problem === null && agent.cameraOnline === true;
  const items = [
    {
      label: names.online,
      icon: 'video',
      value: t(online ? TEXT.online : TEXT.offline, language),
      color: online ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.DANGER,
    },
    {
      label: names.motion,
      icon: 'eye',
      value: t(agent.motion ? TEXT.detected : TEXT.none, language),
      color: agent.motion ? WIDGET_COLORS.WARNING : WIDGET_COLORS.NEUTRAL,
    },
    {
      label: names.last_recording,
      icon: 'film',
      value: agent.lastEvent
        ? formatRecordingTime(agent.lastEvent.timestamp, language)
        : t(TEXT.none, language),
      color: WIDGET_COLORS.NEUTRAL,
    },
  ];
  if (agent.recordingEnabled !== null) {
    items.push({
      label: names.recording,
      icon: 'disc',
      value: t(
        agent.continuous ? TEXT.continuous : agent.recordingEnabled ? TEXT.on : TEXT.off,
        language,
      ),
      color: agent.recordingEnabled ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.WARNING,
    });
  }
  components.push({ type: 'status', items });
  if (settings.show_buttons !== false && agent.problem === null) {
    components.push(button(t(TEXT.record, language), 'circle', ACTIONS.RECORD));
    components.push(button(t(TEXT.refresh, language), 'refresh-cw', ACTIONS.REFRESH));
    if (hub.config.allowRecordingControl && agent.recordingEnabled !== null) {
      components.push(
        agent.recordingEnabled
          ? button(t(TEXT.recordingOff, language), 'pause-circle', ACTIONS.RECORDING_OFF, true)
          : button(t(TEXT.recordingOn, language), 'play-circle', ACTIONS.RECORDING_ON),
      );
    }
  }
  return {
    ttl_seconds: Math.min(Math.max(hub.config.snapshotSeconds || 60, 10), 300),
    components,
  };
}

async function action(hub, { actionKey, settings }) {
  if (!settings?.camera) {
    throw new ActionFailure(ACTION_TEXT.pick);
  }
  const agent = hub.require(settings.camera);
  switch (actionKey) {
    case ACTIONS.REFRESH:
      try {
        await hub.grab(agent, { publish: true });
      } catch (err) {
        throw failureOf(err);
      }
      return {};
    case ACTIONS.RECORD:
      await hub.record(agent);
      return { message: ACTION_TEXT.recordStarted };
    case ACTIONS.RECORDING_ON:
    case ACTIONS.RECORDING_OFF: {
      const on = actionKey === ACTIONS.RECORDING_ON;
      await hub.setRecording(agent, on);
      return { message: on ? ACTION_TEXT.recordingOn : ACTION_TEXT.recordingOff };
    }
    default:
      throw new Error(`Unknown action ${actionKey}`);
  }
}

/** The bytes behind an image key of the widget (raw base64). */
export async function widgetImage(hub, key) {
  const agent = [...hub.agents.values()].find(
    (item) => item.image && imageKey(item) === String(key),
  );
  if (!agent) {
    throw new Error(`Unknown image ${key}`);
  }
  if (agent.image.jpeg.length > MAX_WIDGET_IMAGE_BYTES) {
    throw new Error(
      `Image over the 300 KB of a widget (${Math.round(agent.image.jpeg.length / 1024)} KB)`,
    );
  }
  return agent.image.jpeg.toString('base64');
}

export const WIDGETS = {
  [WIDGET_KEY]: { get, action },
};
