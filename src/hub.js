// -----------------------------------------------------------------------------
// The Kerberos agents and what Gladys sees of them: one KerberosClient per
// configured address, read on the container's own timer (the devices are
// published with should_poll: false, see CLAUDE.md), states, images,
// transport badges and scene triggers.
//
// Motion: Kerberos records on motion, and a recording is listed by the agent
// as soon as it starts (seen on a real agent: under a second after the first
// changed frame). A recording the integration had not seen yet, started
// after the previous one, sets `motion` to 1 for the "motion hold", fires the
// `motion_detected` trigger and sends a fresh image. In continuous mode every
// recording is a time slice, not motion: nothing is fired. A recording the
// user asked for (scene action, widget) is not motion either.
//
// States go through publishChangedStates (only what changed, a heartbeat
// every 12 h so the dashboard never shows "no recent value"). Every time
// source is `now()`, injected by the tests.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { connectionKey } from './config.js';
import { FEATURE_KEYS, buildDevice, deviceIds, deviceName } from './devices.js';
import { KerberosClient } from './kerberos/client.js';
import {
  ACTION_TEXT,
  ActionFailure,
  CONNECTION_TEXT,
  STREAM_LOST,
  checkMessage,
  failureOf,
  withList,
} from './texts.js';

const logger = createLogger({ name: 'kerberos' });

export const WIDGET_KEY = 'camera';
export const TRIGGERS = {
  MOTION: 'motion_detected',
  OFFLINE: 'camera_offline',
};

// Gladys refuses a camera image over 150 KB (the data URI).
export const MAX_IMAGE_URI_CHARS = 150 * 1024;

export const DEFAULT_TIMINGS = {
  // The configuration (name, recording on/off, continuous) is read this often.
  configEveryMs: 60 * 1000,
  // Gladys accepts 12 images a minute per camera.
  minImageSpacingMs: 5000,
  // A camera without image this long fires "Camera offline" (an agent restarts
  // its capture for a few seconds when its configuration is saved).
  offlineAfterMs: 30 * 1000,
  // After turning recordings on or off, the agent restarts: read it back then,
  // up to settleReads times.
  settleMs: 4000,
  settleReads: 3,
  // A recording asked by the user is listed within this delay (under a second
  // on a real agent, plus one reading).
  manualWindowMs: 20 * 1000,
  // Readings missed in a row before an agent that answered is declared down.
  outageAfter: 2,
  heartbeatMs: 12 * 60 * 60 * 1000,
};

const toDataUri = (jpeg) => `image/jpg;base64,${jpeg.toString('base64')}`;

/** Local date and time of a recording, in the feature-name language. */
export function formatRecordingTime(seconds, language, timeZone = process.env.TZ) {
  const options = {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  };
  try {
    return new Intl.DateTimeFormat(language, { ...options, timeZone }).format(
      new Date(seconds * 1000),
    );
  } catch {
    // An unknown TZ: the container's own zone.
    return new Intl.DateTimeFormat(language, options).format(new Date(seconds * 1000));
  }
}

export class KerberosHub {
  /**
   * @param {object} options
   * @param {object} options.gladys GladysIntegration (or the SDK's fake)
   * @param {Function} [options.fetch] fetch of the clients
   * @param {Function} [options.now] clock in ms
   * @param {boolean} [options.timers] run the periodic readings (false in tests)
   * @param {object} [options.timings] DEFAULT_TIMINGS overrides
   * @param {Function} [options.sleep] waits `ms` (tests resolve at once)
   */
  constructor({ gladys, fetch, now = Date.now, timers = true, timings = {}, sleep }) {
    this.gladys = gladys;
    this.fetch = fetch ?? globalThis.fetch;
    this.now = now;
    this.useTimers = timers;
    this.timings = { ...DEFAULT_TIMINGS, ...timings };
    this.sleep = sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.config = null;
    this.agents = new Map();
    this.timers = [];
    this.pending = new Set();
    this.status = null;
    this.lastWidgetRefresh = 0;
  }

  // --- Lifecycle ---------------------------------------------------------------

  async start(config) {
    this.applyConfig(config);
    try {
      await this.refresh();
    } finally {
      // Whatever the first reading gave, the agents are read again on time.
      this.startTimers();
    }
  }

  /** Gladys came back (restart): it may have lost states and statuses. */
  async resync(config) {
    this.status = null;
    for (const agent of this.agents.values()) {
      agent.transport = null;
    }
    this.gladys.forgetPublishedStates?.();
    await this.reconfigure(config);
  }

  async reconfigure(config) {
    const previous = this.config;
    this.applyConfig(config);
    try {
      await this.refresh({
        // Feature names, read-only flag or language changed: publish again.
        force:
          !previous ||
          previous.language !== config.language ||
          previous.allowRecordingControl !== config.allowRecordingControl,
      });
    } finally {
      this.startTimers();
    }
  }

  stop() {
    for (const timer of this.timers) {
      clearInterval(timer);
    }
    this.timers = [];
  }

  /** Resolves once every reading started so far is over (tests). */
  async idle() {
    while (this.pending.size > 0) {
      await Promise.allSettled([...this.pending]);
    }
  }

  track(promise) {
    const tracked = promise.finally(() => this.pending.delete(tracked));
    this.pending.add(tracked);
    return tracked;
  }

  startTimers() {
    this.stop();
    if (!this.useTimers || !this.config) {
      return;
    }
    const every = (ms, fn) => {
      const timer = setInterval(() => {
        this.track(fn()).catch((err) => logger.error('Periodic reading failed', err));
      }, ms);
      timer.unref?.();
      this.timers.push(timer);
    };
    every(this.config.pollSeconds * 1000, () => this.pollAll());
    if (this.config.snapshotSeconds > 0) {
      every(this.config.snapshotSeconds * 1000, () => this.snapshotAll());
    }
  }

  applyConfig(config) {
    const sameConnections = this.config && connectionKey(this.config) === connectionKey(config);
    this.config = config;
    if (sameConnections) {
      return;
    }
    const agents = new Map();
    for (const address of config.agents) {
      const previous = this.agents.get(address.id);
      const client = new KerberosClient({
        agent: address,
        username: config.username,
        password: config.password,
        fetch: this.fetch,
        now: this.now,
      });
      agents.set(
        address.id,
        previous
          ? Object.assign(previous, { client, label: address.label, problem: null })
          : {
              id: address.id,
              label: address.label,
              client,
              name: '',
              problem: null,
              failures: 0,
              answered: false,
              cameraOnline: null,
              recordings: null,
              lastEvent: null,
              baselined: false,
              reading: null,
              motion: 0,
              motionUntil: 0,
              recordingEnabled: null,
              continuous: false,
              configAt: 0,
              offlineSince: null,
              offlineFired: false,
              transport: null,
              image: null,
              imageSeq: 0,
              lastImageAt: 0,
              imageTooLarge: false,
              manualAt: null,
            },
      );
    }
    this.agents = agents;
  }

  // --- Gladys side -------------------------------------------------------------

  ids(agent) {
    return deviceIds(this.gladys, agent.id);
  }

  isCreated(agent) {
    const id = this.ids(agent).device;
    return (this.gladys.devices ?? []).some((device) => device.external_id === id);
  }

  /** The name given in Gladys, else the one read from the agent. */
  displayName(agent) {
    const id = this.ids(agent).device;
    const created = (this.gladys.devices ?? []).find((device) => device.external_id === id);
    return created?.name || deviceName(agent, this.config.language);
  }

  /** The agent behind a device external id, or null. */
  resolveDevice(externalId) {
    for (const agent of this.agents.values()) {
      if (this.ids(agent).device === externalId) {
        return agent;
      }
    }
    return null;
  }

  /** Same, but an unknown device is an ActionFailure. */
  require(externalId) {
    if (!externalId) {
      throw new ActionFailure(ACTION_TEXT.pick);
    }
    const agent = this.resolveDevice(externalId);
    if (!agent) {
      throw new ActionFailure(ACTION_TEXT.unknown);
    }
    return agent;
  }

  createdAgents() {
    return [...this.agents.values()].filter((agent) => this.isCreated(agent));
  }

  requestWidgetRefresh() {
    try {
      this.gladys.requestWidgetRefresh(WIDGET_KEY);
    } catch (err) {
      logger.debug(`Widget refresh not sent: ${err.message}`);
    }
  }

  // --- Readings ----------------------------------------------------------------

  /**
   * Reads every agent (configuration included), publishes the discovered
   * devices and the connection status. Discovery, start, "Check the agents".
   */
  refresh({ force = false } = {}) {
    return this.track(this.doRefresh(force));
  }

  async doRefresh(force) {
    await Promise.all(
      [...this.agents.values()].map((agent) => this.readAgent(agent, { withConfig: true })),
    );
    const devices = [...this.agents.values()]
      .filter((agent) => agent.answered)
      .map((agent) => buildDevice(this.gladys, agent, this.config));
    await this.gladys
      .publishDiscoveredDevices(devices)
      .catch((err) => logger.warn(`Devices not published to Gladys: ${err.message}`));
    if (force) {
      this.gladys.forgetPublishedStates?.();
    }
    await this.publishAll();
    await this.publishStatus();
  }

  /**
   * One reading of every agent; the configuration only when due. Each agent's
   * states are published as soon as it is read: a slow agent delays no other.
   */
  pollAll() {
    return this.track(
      (async () => {
        await Promise.all(
          [...this.agents.values()].map(async (agent) => {
            await this.readAgent(agent, {
              withConfig: this.now() - agent.configAt >= this.timings.configEveryMs,
            });
            if (this.isCreated(agent)) {
              await this.publishAll([agent]);
            }
          }),
        );
        await this.publishStatus();
      })(),
    );
  }

  /** A new image of every added camera that has one to give. */
  snapshotAll() {
    return this.track(
      Promise.all(
        this.createdAgents()
          .filter((agent) => agent.problem === null && agent.cameraOnline)
          .map((agent) => this.grab(agent, { publish: true }).catch(() => {})),
      ),
    );
  }

  /**
   * Reads one agent. A reading still going on (slow agent, timer faster than
   * the timeout) is joined, never doubled: an older answer arriving last
   * would bring back an older recording.
   */
  readAgent(agent, options) {
    if (!agent.reading) {
      agent.reading = this.doReadAgent(agent, options).finally(() => {
        agent.reading = null;
      });
    }
    return agent.reading;
  }

  async doReadAgent(agent, { withConfig }) {
    try {
      const dashboard = await agent.client.dashboard();
      if (withConfig || !agent.answered) {
        const config = await agent.client.config();
        Object.assign(agent, {
          name: config.name,
          recordingEnabled: config.recordingEnabled,
          continuous: config.continuous,
          configAt: this.now(),
        });
      }
      if (agent.problem !== null) {
        logger.info(`Kerberos agent ${agent.label} answers again`);
      } else if (!agent.answered) {
        logger.info(`Kerberos agent ${agent.label} found (${agent.name || 'no name'})`);
      }
      agent.problem = null;
      agent.failures = 0;
      agent.answered = true;
      agent.recordings = dashboard.recordings;
      this.setCameraOnline(agent, dashboard.cameraOnline);
      await this.readEvents(agent, dashboard.events);
    } catch (err) {
      const problem =
        err.kind === 'auth' ? 'auth' : err.kind === 'network' ? 'unreachable' : 'error';
      agent.failures += 1;
      if (
        problem === 'unreachable' &&
        agent.answered &&
        agent.failures < this.timings.outageAfter
      ) {
        // One missed reading (agent restarting its capture, Wi-Fi hiccup) is no outage.
        logger.debug(`Kerberos agent ${agent.label}: ${err.message}`);
        this.expireMotion(agent);
        return;
      }
      if (agent.problem !== problem) {
        logger.warn(`Kerberos agent ${agent.label}: ${err.message}`);
      } else {
        logger.debug(`Kerberos agent ${agent.label}: ${err.message}`);
      }
      agent.problem = problem;
      this.setCameraOnline(agent, false);
    }
    this.expireMotion(agent);
    await this.checkOffline(agent);
  }

  setCameraOnline(agent, online) {
    if (agent.cameraOnline === online) {
      return;
    }
    if (agent.answered && agent.cameraOnline !== null) {
      logger.info(
        online
          ? `Kerberos agent ${agent.label}: camera stream back`
          : `Kerberos agent ${agent.label}: camera stream lost`,
      );
    }
    agent.cameraOnline = online;
    if (online) {
      agent.offlineSince = null;
      agent.offlineFired = false;
    } else if (agent.offlineSince === null) {
      agent.offlineSince = this.now();
    }
    this.requestWidgetRefresh();
  }

  /** "Camera offline", once per loss, after offlineAfterMs. */
  async checkOffline(agent) {
    if (
      agent.offlineSince === null ||
      agent.offlineFired ||
      !agent.answered ||
      this.now() - agent.offlineSince < this.timings.offlineAfterMs ||
      !this.isCreated(agent)
    ) {
      return;
    }
    agent.offlineFired = true;
    await this.gladys
      .publishSceneEvent(TRIGGERS.OFFLINE, {
        camera: this.ids(agent).device,
        camera_name: this.displayName(agent),
      })
      .catch((err) => logger.debug(`Offline trigger not sent: ${err.message}`));
  }

  async readEvents(agent, events) {
    const latest = events.reduce(
      (best, event) => (best === null || event.timestamp > best.timestamp ? event : best),
      null,
    );
    const now = this.now();
    // At least two readings after the clip, whatever the motion check interval.
    const manualWindow = Math.max(
      this.timings.manualWindowMs,
      2 * this.config.pollSeconds * 1000 + 5000,
    );
    if (agent.manualAt !== null && now - agent.manualAt > manualWindow) {
      // A clip asked during a recording going on adds no recording: forget it.
      agent.manualAt = null;
    }
    const previous = agent.lastEvent;
    const baselined = agent.baselined;
    // The first reading is a baseline, even an empty list: what is there is no news.
    agent.baselined = true;
    if (!latest || (previous && latest.timestamp <= previous.timestamp)) {
      return;
    }
    agent.lastEvent = latest;
    if (!baselined || latest.key === previous?.key) {
      return;
    }
    if (agent.manualAt !== null) {
      // The first new recording after a clip asked for is that clip (the
      // agent's clock is not compared: it may be off).
      agent.manualAt = null;
      logger.debug(`Kerberos agent ${agent.label}: the recording asked for has started`);
      return;
    }
    if (agent.continuous) {
      return;
    }
    logger.debug(`Kerberos agent ${agent.label}: new recording ${latest.key}`);
    agent.motion = 1;
    agent.motionUntil = now + this.config.motionHoldSeconds * 1000;
    if (!this.isCreated(agent)) {
      return;
    }
    // The image first: the scene's "Send a camera image" gets this one.
    await this.grab(agent, { publish: true, force: true }).catch(() => {});
    await this.gladys
      .publishSceneEvent(TRIGGERS.MOTION, {
        camera: this.ids(agent).device,
        camera_name: this.displayName(agent),
        recorded_at: formatRecordingTime(latest.timestamp, this.config.language),
      })
      .catch((err) => logger.debug(`Motion trigger not sent: ${err.message}`));
    this.requestWidgetRefresh();
  }

  expireMotion(agent) {
    if (agent.motion === 1 && this.now() >= agent.motionUntil) {
      agent.motion = 0;
      this.requestWidgetRefresh();
    }
  }

  // --- Publishing --------------------------------------------------------------

  statesOf(agent) {
    const ids = this.ids(agent);
    const states = [
      { device_feature_external_id: ids.feature(FEATURE_KEYS.MOTION), state: agent.motion },
    ];
    if (agent.lastEvent) {
      states.push({
        device_feature_external_id: ids.feature(FEATURE_KEYS.LAST_RECORDING),
        text: formatRecordingTime(agent.lastEvent.timestamp, this.config.language),
      });
    }
    if (agent.recordings !== null) {
      states.push({
        device_feature_external_id: ids.feature(FEATURE_KEYS.RECORDINGS),
        state: agent.recordings,
      });
    }
    if (agent.recordingEnabled !== null) {
      states.push({
        device_feature_external_id: ids.feature(FEATURE_KEYS.RECORDING),
        state: agent.recordingEnabled ? 1 : 0,
      });
    }
    return states;
  }

  async publishAll(agents = this.createdAgents()) {
    const states = agents
      .filter((agent) => agent.answered)
      .flatMap((agent) => this.statesOf(agent));
    if (states.length > 0) {
      await this.gladys
        .publishChangedStates(states, { heartbeat: this.timings.heartbeatMs })
        .catch((err) => logger.warn(`States not published: ${err.message}`));
    }
    await this.publishTransports(agents);
  }

  transportOf(agent) {
    if (agent.problem !== null) {
      return { transport: 'unreachable' };
    }
    if (agent.cameraOnline === false) {
      return { transport: 'local', degraded: true, message: STREAM_LOST };
    }
    return { transport: 'local' };
  }

  async publishTransports(agents = this.createdAgents()) {
    const entries = [];
    for (const agent of agents) {
      const entry = { external_id: this.ids(agent).device, ...this.transportOf(agent) };
      const key = JSON.stringify(entry);
      if (agent.transport !== key) {
        agent.transport = key;
        entries.push(entry);
      }
    }
    if (entries.length > 0) {
      await this.gladys
        .publishTransports(entries)
        .catch((err) => logger.debug(`Transports not published: ${err.message}`));
    }
  }

  /** The integration status shown in Gladys, sent when it changes. */
  async publishStatus() {
    const agents = [...this.agents.values()];
    let message = null;
    if (this.config.invalid.length > 0) {
      message = withList(CONNECTION_TEXT.invalid, this.config.invalid);
    } else if (agents.length === 0) {
      message = CONNECTION_TEXT.noAgent;
    } else if (agents.some((agent) => agent.problem === 'auth')) {
      message = withList(
        CONNECTION_TEXT.auth,
        agents.filter((agent) => agent.problem === 'auth').map((agent) => agent.label),
      );
    } else if (agents.every((agent) => agent.problem !== null)) {
      message = CONNECTION_TEXT.unreachable;
    }
    const key = JSON.stringify(message);
    if (key === this.status) {
      return;
    }
    this.status = key;
    await (
      message
        ? this.gladys.setConnectionStatus(false, message)
        : this.gladys.setConnectionStatus(true)
    ).catch((err) => logger.debug(`Status not sent: ${err.message}`));
  }

  // --- Images ------------------------------------------------------------------

  /**
   * A fresh JPEG from the agent, kept for the widget; sent to Gladys when
   * `publish` (at most one every minImageSpacingMs, unless `force`).
   */
  async grab(agent, { publish = false, force = false } = {}) {
    const jpeg = await agent.client.snapshot();
    agent.image = { jpeg, at: this.now() };
    agent.imageSeq += 1;
    if (publish && this.isCreated(agent)) {
      await this.publishImage(agent, { force });
    }
    return jpeg;
  }

  async publishImage(agent, { force = false } = {}) {
    if (!agent.image) {
      return;
    }
    if (!force && this.now() - agent.lastImageAt < this.timings.minImageSpacingMs) {
      return;
    }
    const uri = toDataUri(agent.image.jpeg);
    if (uri.length > MAX_IMAGE_URI_CHARS) {
      if (!agent.imageTooLarge) {
        agent.imageTooLarge = true;
        logger.warn(
          `Kerberos agent ${agent.label}: image of ${Math.round(uri.length / 1024)} KB, over the 150 KB Gladys accepts (lower the agent's base width)`,
        );
      }
      return;
    }
    agent.imageTooLarge = false;
    agent.lastImageAt = this.now();
    await this.gladys
      .publishCameraImage(this.ids(agent).device, uri)
      .catch((err) => logger.debug(`Image not published: ${err.message}`));
  }

  /** The answer to Gladys' onGetImage: a fresh image, else the last one. */
  async imageFor(externalId) {
    const agent = this.require(externalId);
    try {
      await this.grab(agent);
    } catch (err) {
      if (!agent.image) {
        throw failureOf(err);
      }
      logger.debug(`Kerberos agent ${agent.label}: last image served (${err.message})`);
    }
    const uri = toDataUri(agent.image.jpeg);
    if (uri.length > MAX_IMAGE_URI_CHARS) {
      throw new Error(`Image over the 150 KB Gladys accepts (${Math.round(uri.length / 1024)} KB)`);
    }
    return uri;
  }

  // --- Gladys events -------------------------------------------------------------

  async onDeviceCreated(device) {
    const agent = this.resolveDevice(device?.external_id);
    if (!agent) {
      return;
    }
    // Every state again: those published before the device existed were dropped.
    this.gladys.forgetPublishedStates?.(device.external_id);
    agent.transport = null;
    await this.publishAll([agent]);
    if (agent.problem === null && agent.cameraOnline) {
      await this.grab(agent, { publish: true, force: true }).catch(() => {});
    } else {
      await this.publishImage(agent, { force: true });
    }
    this.requestWidgetRefresh();
  }

  // --- Commands ------------------------------------------------------------------

  /** Starts a recording now; it is not motion (no trigger, no motion state). */
  async record(agent) {
    // The agent answers "recording: true" anyway, but records nothing.
    if (agent.continuous) {
      throw new ActionFailure(ACTION_TEXT.continuousClip);
    }
    if (agent.recordingEnabled === false) {
      throw new ActionFailure(ACTION_TEXT.recordRefused);
    }
    try {
      await agent.client.record();
    } catch (err) {
      throw failureOf(err);
    }
    agent.manualAt = this.now();
    logger.info(`Kerberos agent ${agent.label}: recording started by the user`);
  }

  /** Turns the motion recordings of one agent on or off. */
  async setRecording(agent, on) {
    if (!this.config.allowRecordingControl) {
      throw new ActionFailure(ACTION_TEXT.controlDisabled);
    }
    try {
      if (await agent.client.setRecording(on)) {
        // The agent restarts its capture, and only then loads the new setting
        // (not at all while its camera is down): read it back a few times.
        for (let attempt = 0; attempt < this.timings.settleReads; attempt += 1) {
          await this.sleep(this.timings.settleMs);
          const config = await agent.client.config();
          agent.recordingEnabled = config.recordingEnabled;
          if (agent.recordingEnabled === on) {
            break;
          }
        }
      } else {
        agent.recordingEnabled = on;
      }
      agent.configAt = this.now();
    } catch (err) {
      throw failureOf(err);
    }
    await this.publishAll([agent]);
    this.requestWidgetRefresh();
    if (agent.recordingEnabled !== on) {
      throw new ActionFailure(ACTION_TEXT.notApplied);
    }
    logger.info(`Kerberos agent ${agent.label}: motion recordings turned ${on ? 'on' : 'off'}`);
  }

  /** Gladys' onSetValue: only the recording switch can be set. */
  async setValue(device, feature, value) {
    const agent = this.require(device?.external_id);
    if (feature?.external_id !== this.ids(agent).feature(FEATURE_KEYS.RECORDING)) {
      throw new Error(`${feature?.external_id} cannot be set`);
    }
    await this.setRecording(agent, Number(value) === 1);
  }

  /** The "Check the agents" report; an ActionFailure when one fails. */
  async check() {
    await this.refresh();
    const agents = await Promise.all(
      [...this.agents.values()].map(async (agent) => ({
        name: agent.answered ? this.displayName(agent) : '',
        label: agent.label,
        problem: agent.problem,
        version: agent.problem === null ? await agent.client.health().catch(() => null) : null,
        cameraOnline: agent.cameraOnline,
        recordings: agent.recordings,
        recordingEnabled: agent.recordingEnabled,
        continuous: agent.continuous,
      })),
    );
    if (agents.length === 0 && this.config.invalid.length === 0) {
      throw new ActionFailure(CONNECTION_TEXT.noAgent);
    }
    const message = checkMessage(agents, this.config.invalid);
    if (
      agents.some((agent) => agent.problem !== null) ||
      this.config.invalid.length > 0 ||
      agents.length === 0
    ) {
      throw new ActionFailure(message);
    }
    return message;
  }
}
