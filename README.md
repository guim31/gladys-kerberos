# Kerberos.io for Gladys Assistant

An external integration for [Gladys Assistant](https://gladysassistant.com/)
that brings the cameras watched by [Kerberos.io Agent](https://kerberos.io/)
(open source video surveillance, one agent per camera) into Gladys, through the
local REST API of each agent.

Tested against a real Kerberos.io Agent in Docker (v3.16.1) with a simulated
RTSP camera and simulated motion, not yet on an installation in service:
feedback welcome in the [issues](https://github.com/guim31/gladys-kerberos/issues)
or on the Gladys forum.

User documentation: [English](docs/en.md), [français](docs/fr.md),
[Deutsch](docs/de.md), [español](docs/es.md).

## Features

- One Gladys camera per agent, named as in Kerberos: its **image** (sent at the
  chosen pace and at once on motion, and fresh on request), **Motion** (a new
  motion recording, held for a chosen duration), **Last recording**,
  **Recordings** kept by the agent, and **Motion recording** (read only unless
  allowed in the configuration).
- A transport badge per camera: **local**, with an orange dot when the agent
  answers but has no image from its camera, **unreachable** when it does not
  answer.
- Scene triggers: **Kerberos: motion detected** (camera name and recording time
  as variables, image of the moment sent first) and **Kerberos: camera
  offline**.
- Scene actions: **Kerberos: record a clip** (not counted as motion), and
  **Kerberos: motion recordings on or off**, behind an option off by default.
- A **Kerberos camera** dashboard widget: image, camera online, motion, last
  recording, and buttons that can be hidden.
- A **Check the agents** action: version, camera online and recordings of each
  agent.
- Texts in English, French, German and Spanish.

## Requirements

- Gladys Assistant 5.1 or later.
- Kerberos.io Agent (tested with v3.16.1), reachable from Gladys on its web
  port, with a motion region drawn (Settings → Conditions → Region Of
  Interest). No Kerberos Hub account.

## Installation

In Gladys, open **Integrations** and install **Kerberos.io** from the store,
or use **Integrations → Install from GitHub** with the address of this
repository: `https://github.com/guim31/gladys-kerberos`. Then enter the agent
addresses (separated by commas) and their login in the **Configuration** tab,
and add the cameras from the **Discovery** tab. Details in the
[documentation](docs/en.md).

## How it works

Every few seconds, the integration reads `/api/dashboard` of each agent: whether
its camera is online, how many recordings it keeps, and its latest recordings.
Kerberos lists a recording as soon as it starts (under a second after the first
moving frame, on a real agent): a recording not seen before is motion, unless
the agent records continuously or the user asked for the clip. The name and the
recording setting come from `/api/config` once a minute, the images from
`/api/camera/snapshot/jpeg`. Turning the motion recordings off or on writes the
whole configuration back to `/api/config`, as the agent's own web interface
does, and reads it again to check it was applied. The agent's JWT is renewed
before it expires, or when the agent restarts.

The devices are published with `should_poll: false`: the container reads the
agents on its own timer, as the Gladys scheduler only knows a few fixed
frequencies.

## Checked, and what was not

Checked against `kerberos/agent` v3.16.1 in Docker, fed by a mediamtx container
streaming an ffmpeg test pattern whose square moves 15 seconds out of 90:
discovery, the states, a recording listed under a second after motion, the
motion trigger with its image, a clip recorded on request without trigger,
recordings turned off then on, the snapshot, a wrong password, an agent stopped,
an address that does not exist, and the camera stream cut (degraded badge, then
the offline trigger). The Docker image of the integration was run with the
Gladys sandbox limits (read-only, no capabilities, 256 MB) against the same
agent, Gladys being the SDK's fake.

Not checked: a real camera, a real Gladys instance, Kerberos agents older than
3.16, HTTPS behind a reverse proxy, and an agent whose recording is fixed by
`AGENT_CAPTURE_RECORDING` (the integration then reports that the agent kept its
setting).

## Limits

- No live video: Gladys shows images (12 a minute per camera at most).
- Motion is read from the recordings: no recordings, no motion. Motion during a
  recording going on only extends it.
- One login for every agent. Kerberos Hub, Factory, ONVIF and the recordings
  themselves are not covered.
- Each address is a device: changing it creates a new device in Gladys.

## Development

```bash
npm ci
npm test
npm run lint
npm run format:check
npx github:GladysAssistant/integration-store .
```

See [CLAUDE.md](CLAUDE.md) for the architecture and the rules of the code.

## Credits

- [Kerberos.io Agent](https://github.com/kerberos-io/agent) (MIT), whose source
  documents the REST API used here; the test fixtures are answers recorded from
  its official Docker image.
- The Kerberos.io logo on the cover comes from the
  [Kerberos.io agent repository](https://github.com/kerberos-io/agent).

This integration is not affiliated with Kerberos.io. Kerberos.io is a trademark
of its owners.

## License

[Apache 2.0](LICENSE)
