// -----------------------------------------------------------------------------
// Texts the integration sends to Gladys outside the widget (src/widgets.js):
// connection status, action messages and the "Check the agents" report. Four
// languages, the four of the Gladys interface; German says "du", Spanish
// "usted". test/i18n.test.js checks every table.
// -----------------------------------------------------------------------------

/**
 * A failure shown in red by Gladys: the handler throws it, its message is the
 * multi-language object (a returned message shows in green).
 */
export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.message = text;
  }
}

export const INIT_FAILED = {
  en: 'Initialization failed, check the integration logs.',
  fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
  de: 'Initialisierung fehlgeschlagen, sieh dir die Protokolle der Integration an.',
  es: 'La inicialización ha fallado, consulte los registros de la integración.',
};

// Shown by Gladys under the integration name when it is not connected.
export const CONNECTION_TEXT = {
  noAgent: {
    en: 'Enter the address of your Kerberos agents (e.g. 192.168.1.20:8080) in the configuration.',
    fr: "Saisissez l'adresse de vos agents Kerberos (ex. 192.168.1.20:8080) dans la configuration.",
    de: 'Gib die Adresse deiner Kerberos-Agenten (z. B. 192.168.1.20:8080) in der Konfiguration ein.',
    es: 'Introduzca la dirección de sus agentes Kerberos (p. ej. 192.168.1.20:8080) en la configuración.',
  },
  invalid: {
    en: 'Invalid agent address in the configuration:',
    fr: "Adresse d'agent invalide dans la configuration :",
    de: 'Ungültige Agentenadresse in der Konfiguration:',
    es: 'Dirección de agente no válida en la configuración:',
  },
  auth: {
    en: 'The Kerberos agent refuses the user name or password:',
    fr: "L'agent Kerberos refuse l'identifiant ou le mot de passe :",
    de: 'Der Kerberos-Agent lehnt Benutzername oder Passwort ab:',
    es: 'El agente Kerberos rechaza el usuario o la contraseña:',
  },
  unreachable: {
    en: 'No Kerberos agent answers at the configured addresses.',
    fr: 'Aucun agent Kerberos ne répond aux adresses configurées.',
    de: 'Kein Kerberos-Agent antwortet unter den eingestellten Adressen.',
    es: 'Ningún agente Kerberos responde en las direcciones configuradas.',
  },
};

/** A connection text followed by a list of addresses or entries. */
export function withList(text, items) {
  const list = items.slice(0, 5).join(', ') + (items.length > 5 ? '…' : '');
  return Object.fromEntries(
    Object.entries(text).map(([language, value]) => [language, `${value} ${list}`.slice(0, 200)]),
  );
}

// Transport badge: the agent answers, but has no image from the camera.
export const STREAM_LOST = {
  en: 'The agent answers, but receives no image from the camera',
  fr: "L'agent répond, mais ne reçoit plus d'image de la caméra",
  de: 'Der Agent antwortet, empfängt aber kein Bild von der Kamera',
  es: 'El agente responde, pero no recibe imagen de la cámara',
};

// Messages of the scene actions, the widget and the manifest action.
export const ACTION_TEXT = {
  pick: {
    en: 'Choose a camera.',
    fr: 'Choisissez une caméra.',
    de: 'Wähle eine Kamera aus.',
    es: 'Elija una cámara.',
  },
  unknown: {
    en: 'This camera is no longer in the integration configuration.',
    fr: "Cette caméra n'est plus dans la configuration de l'intégration.",
    de: 'Diese Kamera ist nicht mehr in der Konfiguration der Integration.',
    es: 'Esta cámara ya no está en la configuración de la integración.',
  },
  noCamera: {
    en: 'No Kerberos camera added in Gladys.',
    fr: 'Aucune caméra Kerberos ajoutée dans Gladys.',
    de: 'Keine Kerberos-Kamera in Gladys hinzugefügt.',
    es: 'Ninguna cámara Kerberos añadida en Gladys.',
  },
  unreachable: {
    en: 'The Kerberos agent does not answer.',
    fr: "L'agent Kerberos ne répond pas.",
    de: 'Der Kerberos-Agent antwortet nicht.',
    es: 'El agente Kerberos no responde.',
  },
  authFailed: {
    en: 'The Kerberos agent refuses the user name or password.',
    fr: "L'agent Kerberos refuse l'identifiant ou le mot de passe.",
    de: 'Der Kerberos-Agent lehnt Benutzername oder Passwort ab.',
    es: 'El agente Kerberos rechaza el usuario o la contraseña.',
  },
  recordRefused: {
    en: 'The agent did not start a recording (camera restarting, or recordings off).',
    fr: "L'agent n'a pas démarré d'enregistrement (caméra en redémarrage, ou enregistrements désactivés).",
    de: 'Der Agent hat keine Aufnahme gestartet (Kamera startet neu oder Aufnahmen sind aus).',
    es: 'El agente no inició una grabación (cámara reiniciándose o grabaciones desactivadas).',
  },
  continuousClip: {
    en: 'This agent records continuously: there is no separate clip to start.',
    fr: 'Cet agent enregistre en continu : pas de séquence à part à démarrer.',
    de: 'Dieser Agent nimmt dauerhaft auf: Es gibt keinen eigenen Clip zu starten.',
    es: 'Este agente graba de forma continua: no hay un clip aparte que iniciar.',
  },
  unknownCommand: {
    en: 'Unknown command: choose on or off.',
    fr: 'Commande inconnue : choisissez activer ou désactiver.',
    de: 'Unbekannter Befehl: Wähle ein oder aus.',
    es: 'Orden desconocida: elija activar o desactivar.',
  },
  recordStarted: {
    en: 'Recording started',
    fr: 'Enregistrement démarré',
    de: 'Aufnahme gestartet',
    es: 'Grabación iniciada',
  },
  controlDisabled: {
    en: 'Turning recordings on or off is disabled: enable it in the integration configuration.',
    fr: "Activer ou désactiver les enregistrements est désactivé : autorisez-le dans la configuration de l'intégration.",
    de: 'Aufnahmen ein- oder ausschalten ist deaktiviert: Erlaube es in der Konfiguration der Integration.',
    es: 'Activar o desactivar las grabaciones está deshabilitado: permítalo en la configuración de la integración.',
  },
  notApplied: {
    en: 'The agent kept its setting: is recording set by AGENT_CAPTURE_RECORDING in its environment?',
    fr: "L'agent a gardé son réglage : l'enregistrement est-il fixé par AGENT_CAPTURE_RECORDING dans son environnement ?",
    de: 'Der Agent hat seine Einstellung behalten: Wird die Aufnahme durch AGENT_CAPTURE_RECORDING in seiner Umgebung festgelegt?',
    es: 'El agente mantuvo su ajuste: ¿la grabación está fijada por AGENT_CAPTURE_RECORDING en su entorno?',
  },
  recordingOn: {
    en: 'Motion recordings on',
    fr: 'Enregistrements sur mouvement activés',
    de: 'Bewegungsaufnahmen eingeschaltet',
    es: 'Grabaciones por movimiento activadas',
  },
  recordingOff: {
    en: 'Motion recordings off',
    fr: 'Enregistrements sur mouvement désactivés',
    de: 'Bewegungsaufnahmen ausgeschaltet',
    es: 'Grabaciones por movimiento desactivadas',
  },
  noImage: {
    en: 'The agent has no image from the camera.',
    fr: "L'agent n'a pas d'image de la caméra.",
    de: 'Der Agent hat kein Bild von der Kamera.',
    es: 'El agente no tiene imagen de la cámara.',
  },
};

/** The ActionFailure behind an error of the client (KerberosError). */
export function failureOf(err) {
  if (err instanceof ActionFailure) {
    return err;
  }
  if (err?.kind === 'auth') {
    return new ActionFailure(ACTION_TEXT.authFailed);
  }
  if (err?.kind === 'network') {
    return new ActionFailure(ACTION_TEXT.unreachable);
  }
  if (err?.kind === 'refused') {
    return new ActionFailure(ACTION_TEXT.recordRefused);
  }
  if (err?.kind === 'noImage') {
    return new ActionFailure(ACTION_TEXT.noImage);
  }
  return new ActionFailure(
    Object.fromEntries(
      Object.entries(ACTION_TEXT.unreachable).map(([language]) => [
        language,
        String(err?.message ?? err).slice(0, 200),
      ]),
    ),
  );
}

const MAX_LISTED = 10;

// The pieces of the "Check the agents" report, one table per language.
export const CHECK_TEXT = {
  en: {
    title: (ok, count) => `${ok} of ${count} Kerberos agent(s) answer.`,
    version: 'version',
    online: 'camera online',
    offline: 'no image from the camera',
    recordings: (count) => `${count} recording(s)`,
    recordingOff: 'motion recordings off',
    continuous: 'continuous recording (no motion detection)',
    auth: 'user name or password refused',
    unreachable: 'does not answer',
    error: 'does not answer like a Kerberos agent',
    invalid: 'invalid address',
  },
  fr: {
    title: (ok, count) => `${ok} agent(s) Kerberos sur ${count} répondent.`,
    version: 'version',
    online: 'caméra en ligne',
    offline: "pas d'image de la caméra",
    recordings: (count) => `${count} enregistrement(s)`,
    recordingOff: 'enregistrements sur mouvement désactivés',
    continuous: 'enregistrement continu (pas de détection de mouvement)',
    auth: 'identifiant ou mot de passe refusé',
    unreachable: 'ne répond pas',
    error: 'ne répond pas comme un agent Kerberos',
    invalid: 'adresse invalide',
  },
  de: {
    title: (ok, count) => `${ok} von ${count} Kerberos-Agent(en) antworten.`,
    version: 'Version',
    online: 'Kamera online',
    offline: 'kein Bild von der Kamera',
    recordings: (count) => `${count} Aufnahme(n)`,
    recordingOff: 'Bewegungsaufnahmen aus',
    continuous: 'Daueraufnahme (keine Bewegungserkennung)',
    auth: 'Benutzername oder Passwort abgelehnt',
    unreachable: 'antwortet nicht',
    error: 'antwortet nicht wie ein Kerberos-Agent',
    invalid: 'ungültige Adresse',
  },
  es: {
    title: (ok, count) => `${ok} de ${count} agente(s) Kerberos responden.`,
    version: 'versión',
    online: 'cámara en línea',
    offline: 'sin imagen de la cámara',
    recordings: (count) => `${count} grabación(es)`,
    recordingOff: 'grabaciones por movimiento desactivadas',
    continuous: 'grabación continua (sin detección de movimiento)',
    auth: 'usuario o contraseña rechazados',
    unreachable: 'no responde',
    error: 'no responde como un agente Kerberos',
    invalid: 'dirección no válida',
  },
};

/**
 * The report of the "Check the agents" action, in the four languages.
 * @param {Array} agents `{ name, label, problem, version, cameraOnline, recordings,
 *   recordingEnabled, continuous }` per agent
 * @param {string[]} invalid the entries that are not addresses
 */
export function checkMessage(agents, invalid = []) {
  const ok = agents.filter((agent) => !agent.problem).length;
  const message = {};
  for (const [language, text] of Object.entries(CHECK_TEXT)) {
    const lines = [text.title(ok, agents.length)];
    for (const agent of agents.slice(0, MAX_LISTED)) {
      const head = agent.name ? `${agent.name} (${agent.label})` : agent.label;
      const flags = agent.problem
        ? [text[agent.problem] ?? text.error]
        : [
            agent.version ? `${text.version} ${agent.version}` : null,
            agent.cameraOnline ? text.online : text.offline,
            agent.recordings === null ? null : text.recordings(agent.recordings),
            agent.continuous ? text.continuous : null,
            agent.recordingEnabled === false ? text.recordingOff : null,
          ].filter(Boolean);
      lines.push(`- ${head}: ${flags.join(', ')}`);
    }
    if (agents.length > MAX_LISTED) {
      lines.push('…');
    }
    for (const entry of invalid.slice(0, 3)) {
      lines.push(`- ${entry}: ${text.invalid}`);
    }
    message[language] = lines.join('\n');
  }
  return message;
}
