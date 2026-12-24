# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

### Added

- Kerberos.io Agents (one per camera), reached through their local API at the
  addresses of the configuration (port 80 by default), with their login.
- One Gladys camera per agent: its image (at the chosen pace, and at once on
  motion), **Motion** (a new motion recording, held for a chosen duration),
  **Last recording**, **Recordings** kept, and **Motion recording** (read only
  unless allowed in the configuration).
- A transport badge per camera: unreachable agent, or agent without image from
  its camera (orange dot).
- Scene triggers **Kerberos: motion detected** (with the image of the moment)
  and **Kerberos: camera offline**.
- Scene actions **Kerberos: record a clip** and **Kerberos: motion recordings
  on or off** (the latter behind an option, off by default).
- A **Kerberos camera** dashboard widget: image, camera online, motion, last
  recording, and buttons to record a clip, bring a new image and, when
  allowed, turn the motion recordings off or on.
- The **Check the agents** action, and the documentation in English, French,
  German and Spanish.
