<div align="center">

<h1>Telus Recordings/Alarm.com Recordings</h1>

[![HACS Custom](https://img.shields.io/badge/HACS-CUSTOM-41BDF5?style=for-the-badge&logo=home-assistant&logoColor=white&labelColor=555555)](https://github.com/hacs/integration)
[![Home Assistant Custom Integration](https://img.shields.io/badge/HOME%20ASSISTANT-CUSTOM%20INTEGRATION-41BDF5?style=for-the-badge&logo=home-assistant&logoColor=white&labelColor=555555)](https://www.home-assistant.io/)
[![Latest release](https://img.shields.io/github/v/release/Wheemer/telus-recordings?include_prereleases&style=for-the-badge&logo=github&logoColor=white&label=RELEASE&labelColor=555555&color=22C55E)](https://github.com/Wheemer/telus-recordings/releases)
[![Downloads](https://img.shields.io/github/downloads/Wheemer/telus-recordings/total?style=for-the-badge&logo=github&logoColor=white&label=DOWNLOADS&labelColor=555555&color=8A2BE2)](https://github.com/Wheemer/telus-recordings/releases)

</div>

## What It Does

TELUS Recordings brings saved TELUS SmartHome Security camera clips into Home
Assistant. Choose a date or scroll the timeline to find a recording, then play
clips in order with the gaps skipped. The panel uses the existing security
account in Home Assistant. Alarm.com accounts are also supported.

> [!IMPORTANT]
> Playback inside the panel uses saved cloud clips. For cameras with an onboard
> recording schedule, **Open Smart View in TELUS** opens SD-card playback in the
> provider's portal.

## Features

- Calendar dots for dates with available recordings.
- A wall-clock timeline with recording ranges, detection markers, seeking, and
  zoom. Scroll past midnight to move between dates.
- Automatic playback through the selected day's clips, with the playhead
  following each clip's actual recording time.
- Camera, date, zoom, detection filter, and playback position restored when you
  reload the same browser tab.
- Monthly clip upload meter for Home Assistant administrators.
- Automatic camera selection when only one camera is available.

## Requirements

- Home Assistant and a camera with saved TELUS or Alarm.com cloud clips.
- A compatible build of the [Alarm.com integration](https://github.com/ibasebcast/ha-alarmdotcom)
  that exposes the camera to Home Assistant. TELUS sign-in support is tracked in
  [upstream PR #208](https://github.com/ibasebcast/ha-alarmdotcom/pull/208).
- Home Assistant read access to the camera.

## Installation

### HACS

[![Open your Home Assistant instance and add this repository to HACS.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Wheemer&repository=telus-recordings&category=integration)

1. Add `https://github.com/Wheemer/telus-recordings` as a custom repository in
   the HACS **Integration** category.
2. Download **TELUS Recordings** and restart Home Assistant.

### Manual

Download the manual-install ZIP from the [latest release](https://github.com/Wheemer/telus-recordings/releases/latest).
Copy its `custom_components/alarmdotcom_recordings` folder to:

```text
/config/custom_components/alarmdotcom_recordings
```

Restart Home Assistant.

## Setup

1. In the companion Alarm.com integration, select **TELUS SmartHome Security**
   and sign in with My TELUS. If you have an Alarm.com account, select
   **Alarm.com** instead.
2. Go to **Settings > Devices & services > Add integration** and select
   **TELUS Recordings**. Existing YAML installations import automatically.
3. Open **TELUS Recordings** (`/telus-recordings`) in the sidebar.
   Alarm.com accounts use **Alarm.com Recordings** (`/alarmdotcom-recordings`).

### Dashboard Card

Add `/alarmdotcom_recordings/alarm-recordings-card.js` as a JavaScript module
resource, then add the camera card:

```yaml
type: custom:alarm-recordings-card
entity: camera.front_camera
```

## Updating

After changing panel assets, use **Reload** on the integration and reopen the
panel. Updates to Python code require a Home Assistant Core restart.

## Support

[Report an issue](https://github.com/Wheemer/telus-recordings/issues) with your
Home Assistant version, camera model, account provider, and the steps to
reproduce the problem.
