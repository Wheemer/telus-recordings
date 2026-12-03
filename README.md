# TELUS Recordings

Browse saved TELUS SmartHome Security camera clips in Home Assistant. The sidebar panel follows the Tuya Recordings workflow, with a calendar of recording days, a scrollable timeline, and detection markers. Alarm.com accounts are supported as an alternative.

## Install

1. Set up the Alarm.com integration with a build that supports your camera and account provider. For TELUS, select **TELUS SmartHome Security** and sign in with My TELUS. Follow [upstream PR #208](https://github.com/ibasebcast/ha-alarmdotcom/pull/208) for provider support. For an Alarm.com account, select **Alarm.com** instead.
2. Add this repository to HACS as a custom repository in the **Integration** category, then download **TELUS Recordings**. For a manual installation, copy `custom_components/alarmdotcom_recordings` from the release archive to your Home Assistant configuration directory.
3. Restart Home Assistant, then use **Settings → Devices & services → Add integration → TELUS Recordings**. Existing YAML installations import automatically as a reloadable config entry.
4. Open **TELUS Recordings** at `/telus-recordings`. Alarm.com accounts use **Alarm.com Recordings** at `/alarmdotcom-recordings`.

The companion reuses the camera account already connected to Home Assistant. The Home Assistant user needs read access to the camera. The monthly cloud upload meter is available to Home Assistant administrators.

## Playback

- Use the calendar to find dates with recordings, or scroll the timeline past midnight to change dates.
- Playback advances through the selected day’s clips, skipping gaps and keeping the playhead in sync.
- The current browser tab remembers the camera, date, zoom, detection filter, and playback position.
- On supported TELUS cameras with an onboard recording schedule, the panel links to Smart View in the TELUS portal. Playback inside this panel uses saved cloud clips.

For a single-camera dashboard card, add `/alarmdotcom_recordings/alarm-recordings-card.js` as a JavaScript module and configure the card:

```yaml
type: custom:alarm-recordings-card
entity: camera.front_camera
```

After updating panel assets, use **Reload** on the integration and reopen the panel. Python changes require a Home Assistant Core restart.

The companion uses camera and session interfaces from the Alarm.com integration. Compatibility with future provider or integration releases may require an update.
