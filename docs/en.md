# Kerberos.io

Brings the cameras watched by [Kerberos.io Agent](https://kerberos.io/) (open source video
surveillance, one agent per camera) into Gladys: their image, the motion they record, whether the
camera is online, the latest recording and how many are kept. A new motion recording starts scenes,
with the image of the moment, which a scene can send you. Scenes can also record a clip, and, if you
allow it, turn the motion recordings of a camera off and on.

Tested against a real Kerberos.io Agent in Docker (v3.16.1) with a simulated network camera, not yet
on an installation in service: feedback welcome on
[GitHub](https://github.com/guim31/gladys-kerberos/issues) or on the Gladys forum.

## What you need

- Gladys 5.1 or later.
- One or more Kerberos.io Agents (Docker, Raspberry Pi, Linux), reachable from Gladys on their web
  port. No Kerberos Hub account: everything goes through the local API of each agent.
- The login of the agents: `AGENT_USERNAME` and `AGENT_PASSWORD`, `root` / `root` by default.
- A **motion region** drawn in each agent (Settings → Conditions → Region Of Interest): without one, Kerberos
  detects no motion, and records nothing.

## Installation

1. In Gladys, open **Integrations**, find **Kerberos.io** and install it.
2. In its **Configuration** tab, fill in:
   - **Agent addresses**: the address of each agent, separated by commas, e.g.
     `192.168.1.20:8080, 192.168.1.20:8081`. Without a port, 80 is used; add `https://` behind a
     reverse proxy. Each address becomes a Gladys device: changing it later creates a new device.
   - **User name** and **Password**: the same for every agent (`root` and an empty password stand
     for the Kerberos defaults).
   - **Motion check**: how often each agent is read (5, 10 or 30 seconds, 5 by default).
   - **Image refresh**: how often each camera image is sent to Gladys (30 seconds to 15 minutes, 1
     minute by default, or only on motion). A new recording also sends one at once.
   - **Motion duration**: how long the **Motion** feature stays at 1 after a new recording (30
     seconds to 5 minutes, 1 minute by default).
   - **Allow turning recordings off**: off by default. On, the **Motion recording** feature becomes
     a switch, and the scene action and the widget button work. For a camera already added, click **Update** on it in the **Discovery** tab.
   - **Language of the names**: the language of the feature names given when a camera is added.
3. Save, then open the **Discovery** tab: one device per agent, named as in Kerberos. Add the ones
   you want.
4. **Check the agents** shows what the integration reads: version, camera online, recordings, for
   each agent. It shows in red when one of them fails.

## The Gladys devices

Each Kerberos agent becomes a Gladys camera with:

| Feature              | What it is                                                                         |
| -------------------- | ---------------------------------------------------------------------------------- |
| **Image**            | The camera image, sent at the chosen pace and at once on motion.                   |
| **Motion**           | 1 when the agent starts a new motion recording, back to 0 after the duration.      |
| **Last recording**   | Date and time of the latest recording.                                             |
| **Recordings**       | How many recordings the agent keeps.                                               |
| **Motion recording** | 1 when the agent records on motion. Read only unless allowed in the configuration. |

Kerberos lists a recording as soon as it starts (under a second after the first moving frame, seen
on a real agent): the integration reads this list and takes each new recording for motion. A clip
recorded on request (scene action, widget) is not motion. In **continuous recording** mode, every
recording is a time slice, so **Motion** stays at 0.

Whether the agent answers and has an image from its camera shows on the device badge: **local**
when all is well, with an orange dot when the agent answers but the camera sends nothing,
**unreachable** when the agent does not answer.

## Dashboard widget

**Kerberos camera** shows the image of a camera, whether it is online, motion, the last recording
and whether it records on motion, and two buttons: **Record a clip** and **New image**. With
**Allow turning recordings off**, a third button turns the motion recordings off (after a
confirmation) or back on. **Show the buttons** hides them.

## Scenes

### Triggers

- **Kerberos: motion detected**: an agent starts a new motion recording. Filter: the camera (empty
  = all). Variables: the camera name and the recording time. The image of the moment is sent to
  Gladys first.
- **Kerberos: camera offline**: for 30 seconds, an agent has no image from its camera, or the agent
  itself stops answering. Fired once per loss.

### Actions

- **Kerberos: record a clip**: starts a recording now on a camera (the length set in the agent). It
  does not count as motion.
- **Kerberos: motion recordings on or off**: turns the motion recordings of one camera, or of all
  those added in Gladys when the camera is left empty, on or off. Needs **Allow turning recordings
  off**. Output: how many cameras changed. The agent restarts its capture for a few seconds.

The core's **Send a camera image** action sends the last image of a camera: right after **Kerberos:
motion detected**, it is the image of that moment.

### Scene ideas

- **Intrusion**: **Kerberos: motion detected** on the "Garden" camera, while nobody is home → **Send
  a camera image** of that camera to your phone.
- **Door opened**: an opening sensor opens → **Kerberos: record a clip** on the entrance camera.
- **Privacy at home**: when someone is back, **Kerberos: motion recordings on or off**, Turn off,
  on the indoor cameras; Turn on when everyone leaves.
- **Camera lost**: **Kerberos: camera offline** → send a message with the camera name.

## Troubleshooting

- **"No Kerberos agent answers"**: open `http://<address>` in a browser: the agent's login page
  should show. Check the port published by Docker and that no firewall blocks Gladys.
- **"The Kerberos agent refuses the user name or password"**: they are `AGENT_USERNAME` and
  `AGENT_PASSWORD` of the agent (`root` / `root` by default), the same for every agent.
- **Motion stays at 0**: draw a motion region in the agent, and check that it records on motion
  (not continuous). A new recording appears in the agent's dashboard at each motion.
- **"The agent kept its setting"**: the recording is fixed by `AGENT_CAPTURE_RECORDING` in the
  agent's environment (Docker Compose): remove the variable to control it from Gladys.
- **No image in Gladys**: an image over 150 KB is refused by Gladys; lower the base width of the
  agent (its camera settings, 640 pixels by default).
- **More details**: the integration logs (Integrations → Kerberos.io → Logs); set `LOG_LEVEL` to
  `debug` to see each request.

## Limits

- No live video: Gladys shows images, sent at the chosen pace (Gladys keeps 12 images a minute per
  camera at most). The live stream is watched in Kerberos.
- Motion is read from the recordings, every few seconds: with recordings off, no motion is seen;
  motion during a recording already going on extends it and starts nothing new.
- One login for all agents. Kerberos Hub, Factory, ONVIF (PTZ, inputs, outputs) and the recordings
  themselves are not covered.
- Turning recordings off writes the agent's whole configuration back, as its own web interface
  does.
- Tested with Kerberos.io Agent v3.16.1 in Docker and a simulated camera, without a real
  installation: feedback welcome.

This integration is not affiliated with Kerberos.io.
