const NAVIGATION_KEY = "alarmdotcom-recordings.navigation.v1";
const DETECTIONS = {
  person: { label: "Person", color: "#c92338" },
  vehicle: { label: "Vehicle", color: "#2f81d5" },
  animal: { label: "Animal", color: "#2d9d63" },
  package: { label: "Package", color: "#ab65cd" },
};

class AlarmRecordingsCard extends HTMLElement {
  setConfig(config) {
    if (!config.entity?.startsWith("camera.")) throw new Error("Select a camera entity");
    this.config = config;
    this.requestId = (this.requestId ?? 0) + 1;
    this.root ??= this.attachShadow({ mode: "open" });
    this.root.innerHTML = `
      <style>
        :host { --recordings-accent: #e85b24; display: block; color: var(--primary-text-color);
          font-family: var(--paper-font-body1_-_font-family, Roboto, Arial, sans-serif); }
        * { box-sizing: border-box; }
        .page { max-width: 1600px; margin: 0 auto; padding: 12px 20px; }
        .page-heading { display: flex; align-items: center; gap: 10px; margin: 0 0 10px; }
        .page-heading > ha-icon { color: var(--recordings-accent); --mdc-icon-size: 26px; }
        h1 { font-size: 20px; line-height: 1.2; font-weight: 600; margin: 0; }
        .page-heading p { margin: 1px 0 0; font-size: 12px; color: var(--secondary-text-color); }
        .recording-summary { margin-inline-start: auto; display: flex; align-items: center;
          gap: 12px; text-align: right; }
        .page-heading .recording-summary p { margin: 0; }
        .clip-quota { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 4px 8px; }
        #clip-quota-progress { appearance: none; width: clamp(40px, 8vw, 100px); height: 12px;
          border: 0; border-radius: 6px; overflow: hidden; background: var(--divider-color);
          --quota-fill: var(--primary-color); }
        #clip-quota-progress[data-warning] { --quota-fill: var(--warning-color, #c78119); }
        #clip-quota-progress::-webkit-progress-bar { background: var(--divider-color); }
        #clip-quota-progress::-webkit-progress-value { background: var(--quota-fill); }
        #clip-quota-progress::-moz-progress-bar { background: var(--quota-fill); }
        .toolbar { display: grid; grid-template-columns: minmax(180px, 260px) minmax(150px, 220px) 1fr auto;
          gap: 12px; align-items: end; padding-bottom: 10px; margin-bottom: 10px;
          border-bottom: 1px solid var(--divider-color); }
        .toolbar[data-single] { grid-template-columns: minmax(150px, 220px) 1fr auto; }
        label, .field { display: grid; gap: 6px; color: var(--secondary-text-color); font-size: 13px; }
        .status { align-self: center; color: var(--secondary-text-color); font-size: 13px; }
        select, button { height: 44px; min-width: 0; border: 1px solid var(--divider-color); border-radius: 6px;
          background: var(--card-background-color); color: var(--primary-text-color); font: inherit; }
        select { padding: 0 12px; width: 100%; color-scheme: light dark; }
        button { display: inline-flex; align-items: center; justify-content: center;
          gap: 8px; padding: 0 14px; cursor: pointer; }
        button:focus-visible, select:focus-visible { outline: 2px solid var(--recordings-accent); outline-offset: 3px; }
        button:disabled { opacity: 0.45; cursor: default; }
        .icon-button { width: 44px; padding: 0; }
        .date-field { position: relative; }
        .date-button { width: 100%; justify-content: space-between; padding-inline: 12px 8px; }
        .date-button ha-icon { --mdc-icon-size: 20px; color: var(--secondary-text-color); }
        .date-button[aria-expanded="true"] ha-icon { transform: rotate(180deg); }
        .calendar-popover { position: absolute; z-index: 20; top: calc(100% + 6px); left: 0;
          width: min(310px, calc(100vw - 32px)); padding: 10px; border: 1px solid var(--divider-color);
          border-radius: 6px; background: var(--card-background-color); box-shadow: 0 8px 24px #0004;
          color: var(--primary-text-color); }
        .calendar-header { display: grid; grid-template-columns: 40px 1fr 40px; align-items: center; margin-bottom: 6px; }
        .calendar-header strong { text-align: center; font-size: 14px; font-weight: 600; }
        .calendar-header button { width: 40px; height: 40px; padding: 0; border: 0; }
        .calendar-header ha-icon { --mdc-icon-size: 20px; }
        .calendar-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 3px; }
        .calendar-weekday { min-height: 24px; display: grid; place-items: center; color: var(--secondary-text-color); font-size: 11px; }
        .calendar-day { position: relative; width: 100%; height: 36px; padding: 0; border: 0; border-radius: 4px;
          color: var(--secondary-text-color); background: transparent; font-variant-numeric: tabular-nums; }
        .calendar-day.selected { background: var(--recordings-accent); color: #fff; }
        .calendar-day.has-recordings::after { content: ""; position: absolute; bottom: 3px; left: 50%;
          width: 5px; height: 5px; translate: -50%; border-radius: 50%; background: #c92338; }
        .calendar-day.selected::after { background: white; }
        video { width: 100%; border-radius: var(--ha-card-border-radius, 12px); background: #000; }
        [hidden], .timeline-player > [hidden] { display: none !important; }
        .timeline-view { display: grid; grid-template-columns: minmax(0, 760px); justify-content: center;
          align-items: start; gap: 8px; padding-block: 4px; background: var(--card-background-color); }
        .timeline-player { position: relative; width: 100%; aspect-ratio: 16 / 9; justify-self: center;
          overflow: hidden; border: 1px solid var(--divider-color); border-radius: 6px;
          contain: layout paint; background: #101010; }
        .timeline-player > * { width: 100%; height: 100%; object-fit: contain; }
        .timeline-poster { display: grid; place-content: center; justify-items: center; gap: 8px; color: #eee;
          background: #161616; }
        .timeline-poster ha-icon { color: #e85b24; --mdc-icon-size: 58px; }
        .timeline-shell { --marker-radius: 2px; width: 100%; padding-block-start: 8px;
          background: var(--card-background-color); overflow: hidden; }
        .timeline-heading { display: flex; flex-wrap: wrap; justify-content: space-between;
          align-items: center; gap: 4px 8px; padding: 3px 0 0; }
        #timeline-clock { font-size: 16px; white-space: nowrap; font-variant-numeric: tabular-nums; }
        .time-ruler-wrap { position: relative; height: 68px; overflow: hidden;
          background: var(--secondary-background-color); border-block: 1px solid var(--divider-color); }
        .time-ruler { width: 100%; height: 100%; overflow-x: auto; overflow-y: hidden;
          scrollbar-width: none; overscroll-behavior-x: contain; touch-action: pan-y; cursor: grab; }
        .time-ruler[data-dragging="true"] { cursor: grabbing; user-select: none; }
        .time-ruler-content { position: relative; width: 2880px; height: 100%; margin-inline: 50%;
          background-image: repeating-linear-gradient(to right, transparent 0, transparent 19px,
            var(--divider-color) 19px, var(--divider-color) 20px);
          background-size: 120px 8px; background-position: 0 24px; background-repeat: repeat-x; }
        .timeline-hour { position: absolute; top: 5px; translate: -50% 0; font-size: 11px;
          color: var(--secondary-text-color); white-space: nowrap; }
        .timeline-hour::after { content: ""; position: absolute; left: 50%; top: 15px;
          width: 1px; height: 12px; background: var(--secondary-text-color); }
        .timeline { position: absolute; inset: 53px 0 auto; height: 10px;
          background: color-mix(in srgb, var(--divider-color) 55%, transparent); }
        .range { position: absolute; height: 100%; min-width: 6px; padding: 0;
          border: 0; border-radius: var(--marker-radius); background: var(--secondary-text-color, #656d78); }
        .range[aria-pressed="true"] { background: var(--primary-text-color); z-index: 1; }
        .timeline-playhead { pointer-events: none; position: absolute; z-index: 3; left: 50%;
          top: 0; bottom: 0; width: 2px; background: #ff592a; }
        .timeline-playhead::before { content: ""; position: absolute; left: 0; translate: -50%;
          border-inline: 7px solid transparent; border-top: 9px solid #ff592a; }
        .detection-lane { position: absolute; inset: 34px 0 auto; height: 18px; pointer-events: none; }
        .detection-marker { position: absolute; top: 3px; width: 5px; height: 12px;
          border-radius: var(--marker-radius); background: var(--detection-color); pointer-events: auto; }
        .timeline-legend { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 4px 8px;
          font-size: 12px; color: var(--secondary-text-color); }
        .timeline-legend i { width: 13px; height: 5px; border-radius: var(--marker-radius); background: var(--secondary-text-color); }
        .timeline-legend button { height: auto; min-height: 24px; padding-inline: 4px; border: 0; gap: 4px; }
        .timeline-legend button[aria-pressed="true"] { color: var(--primary-text-color); font-weight: 600; }
        .timeline-legend b { width: 5px; height: 12px; border-radius: var(--marker-radius); background: var(--detection-color); }
        .person-navigation { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
        .timeline-control-group { display: grid; justify-items: center; gap: 4px; }
        .timeline-control-group + .timeline-control-group { border-inline-start: 1px solid var(--divider-color); padding-inline-start: 12px; }
        .timeline-control-label { font-size: 12px; color: var(--secondary-text-color); }
        .timeline-control-buttons { display: flex; gap: 5px; }
        .timeline-control-buttons button { width: 36px; height: 36px; padding: 0; border-color: transparent; }
        @media (min-width: 651px) { .timeline-player { max-height: clamp(225px, calc(100vh - 370px), 427.5px); } }
        @media (max-width: 650px) {
          .page { padding: 12px 12px; }
          .toolbar { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto; gap: 12px 8px; }
          .toolbar[data-single] { grid-template-columns: minmax(0, 1fr) auto; }
          .toolbar .status { grid-column: 1 / -1; grid-row: 2; min-height: 20px; }
          .toolbar .icon-button { grid-column: -2; grid-row: 1; }
          .calendar-popover { left: auto; right: 0; }
          .toolbar[data-single] .calendar-popover { left: 0; right: auto; }
          .timeline-player { width: 100%; }
        }
      </style>
      <div class="page">
        <header class="page-heading">
          <ha-icon icon="mdi:cctv"></ha-icon>
          <div><h1>Alarm.com Recordings</h1><a id="smart-view" href="https://smarthome-security.telus.com/web/system/video/onboard" target="_blank" rel="noopener noreferrer" hidden>Open Smart View in TELUS</a></div>
          <div class="recording-summary">
            <p id="recording-source">Saved cloud recordings</p>
            <div class="clip-quota">
              <progress id="clip-quota-progress" aria-label="Monthly clip upload quota used" hidden></progress>
              <p id="clip-usage" hidden></p>
            </div>
          </div>
        </header>
        <div class="toolbar" data-single>
          <label id="camera-picker" hidden>Camera <select id="camera"></select></label>
          <div class="field date-field">
            <span>Date</span>
            <button id="date-button" class="date-button" type="button" aria-haspopup="dialog" aria-expanded="false">
              <span></span><ha-icon icon="mdi:chevron-down" aria-hidden="true"></ha-icon>
            </button>
            <input id="day" type="hidden">
            <div class="calendar-popover" role="dialog" aria-label="Recording date" hidden></div>
          </div>
          <div class="status" role="status"></div>
          <button id="refresh" class="icon-button" type="button" title="Refresh recordings" aria-label="Refresh recordings"><ha-icon icon="mdi:refresh"></ha-icon></button>
        </div>
        <section class="timeline-view" aria-label="Recording timeline">
          <div class="timeline-player">
            <button class="timeline-poster" id="play" disabled><ha-icon icon="mdi:play-circle"></ha-icon>Play recording</button>
            <video controls playsinline preload="metadata" hidden></video>
          </div>
          <div class="timeline-shell">
          <div class="time-ruler-wrap">
            <div class="time-ruler" role="slider" tabindex="0" aria-label="Recording timeline" aria-valuemin="0" aria-valuemax="86400" aria-valuenow="0">
              <div class="time-ruler-content"><div class="timeline"></div><div class="detection-lane" aria-label="Detections"></div></div>
            </div>
            <div class="timeline-playhead" aria-hidden="true"></div>
          </div>
          <div class="timeline-heading">
            <span id="timeline-clock"></span>
            <div class="timeline-legend"><i></i><span>Recorded video</span></div>
            <div class="person-navigation">
              <div class="timeline-control-group">
                <span id="detection-label" class="timeline-control-label">Person detection</span>
                <div class="timeline-control-buttons">
                  <button id="previous-detection" type="button" aria-label="Previous detection"><ha-icon icon="mdi:chevron-left"></ha-icon></button>
                  <button id="next-detection" type="button" aria-label="Next detection"><ha-icon icon="mdi:chevron-right"></ha-icon></button>
                </div>
              </div>
              <div class="timeline-control-group">
                <span class="timeline-control-label">Timeline zoom</span>
                <div class="timeline-control-buttons">
                  <button id="zoom-out" type="button" aria-label="Zoom out"><ha-icon icon="mdi:minus"></ha-icon></button>
                  <button id="zoom-in" type="button" aria-label="Zoom in"><ha-icon icon="mdi:plus"></ha-icon></button>
                </div>
              </div>
            </div>
          </div>
          </div>
        </section>
      </div>`;
    this.camera = this.root.querySelector("#camera");
    this.day = this.root.querySelector("#day");
    this.dateButton = this.root.querySelector("#date-button");
    this.calendar = this.root.querySelector(".calendar-popover");
    this.recordedDays = new Map();
    this.calendarMonths = new Map();
    this.timeline = this.root.querySelector(".timeline");
    this.detections = this.root.querySelector(".detection-lane");
    this.ruler = this.root.querySelector(".time-ruler");
    this.selectedDetection = "person";
    this.zoom = 1;
    this.status = this.root.querySelector('[role="status"]');
    this.video = this.root.querySelector("video");
    this.playButton = this.root.querySelector("#play");
    this.playButton.onclick = () => this.playAt(this.timeAtPlayhead());
    this.camera.onchange = () => this.load();
    this.dateButton.onclick = () => this.toggleCalendar();
    this.root.querySelector(".date-field").onkeydown = (event) => {
      if (event.key === "Escape" && !this.calendar.hidden) this.closeCalendar();
    };
    this.root.querySelector("#refresh").onclick = () => this.load(this.navigationSnapshot());
    this.video.onerror = () => {
      if (!this.video.hidden) {
        this.clearVideo();
        this.status.textContent = "Playback failed. Select a recording to retry.";
      }
    };
    this.setupTimeline();
    this.setupDetections();
    this.loaded = false;
    this.start();
  }

  set hass(hass) {
    this.connection = hass.connection;
    this.userId = hass.user?.id;
    this.canReadUsage = hass.user?.is_admin;
    this.timeZone = hass.config.time_zone;
    const timeFormat = hass.locale?.time_format;
    const language = timeFormat === "system" ? undefined : hass.locale?.language;
    if (this.timeFormat !== timeFormat || this.timeLanguage !== language) {
      this.timeFormat = timeFormat;
      this.timeLanguage = language;
      this.updateHourLabels();
      if (Number.isFinite(this.playheadTime)) this.updateClock(this.timeAtPlayhead());
    }
    this.start();
  }

  connectedCallback() {
    this.ownerDocument.addEventListener("click", this.dismissCalendarOutside, true);
    window.addEventListener("pagehide", this.saveNavigation);
    this.start();
  }

  disconnectedCallback() {
    this.ownerDocument.removeEventListener("click", this.dismissCalendarOutside, true);
    window.removeEventListener("pagehide", this.saveNavigation);
    if (!this.video) return;
    this.saveNavigation();
    clearTimeout(this.wheelTimer);
    this.requestId++;
    this.loaded = false;
    this.clearVideo();
  }

  start() {
    if (!this.isConnected || !this.connection || !this.config || this.loaded) return;
    this.loaded = true;
    const parts = this.dateParts(new Date());
    this.day.value = `${parts.year}-${parts.month}-${parts.day}`;
    const saved = this.restoreNavigation();
    if (saved?.day <= this.day.value) this.day.value = saved.day;
    if ([0.5, 1, 2, 4, 8, 16].includes(saved?.zoom)) this.zoomBy(saved.zoom / this.zoom);
    if (Object.hasOwn(DETECTIONS, saved?.detection)) {
      this.root.querySelector(`[data-category="${saved.detection}"]`)?.click();
    }
    this.updateDateLabel();
    this.load(saved);
  }

  navigationSnapshot() {
    if (!this.navigationReady) return null;
    const selected = this.timeline.querySelector('[aria-pressed="true"]');
    const clip = this.clips[Number(selected?.dataset.index)];
    const playback = clip && !this.video.hidden && !this.scrubbing && !this.ruler.dataset.dragging
      ? { id: clip.id, offset: this.video.currentTime, playing: !this.video.paused && !this.video.ended }
      : null;
    return {
      camera: this.camera.value, day: this.day.value, time: this.timeAtPlayhead(),
      zoom: this.zoom, detection: this.selectedDetection, playback,
    };
  }

  saveNavigation = () => {
    if (!this.config?.useCameraPicker || !this.userId) return;
    const state = this.navigationSnapshot();
    if (!state) return;
    try {
      sessionStorage.setItem(`${NAVIGATION_KEY}:${this.userId}`, JSON.stringify(state));
    } catch {
      // Playback can continue when browser storage is unavailable.
    }
  };

  restoreNavigation() {
    if (!this.config.useCameraPicker || !this.userId) return null;
    try {
      const saved = JSON.parse(sessionStorage.getItem(`${NAVIGATION_KEY}:${this.userId}`));
      if (saved && /^\d{4}-\d{2}-\d{2}$/.test(saved.day) && typeof saved.camera === "string") return saved;
    } catch {
      // Start on the current day if the session cannot be read.
    }
    return null;
  }

  call(page, clipId) {
    return this.connection.sendMessagePromise({
      type: "alarmdotcom_recordings/clips",
      entity_id: this.camera.value || this.config.entity,
      day: this.day.value,
      page,
      ...(page === 1 && !clipId ? { include_onboard_status: true } : {}),
      ...(clipId ? { clip_id: clipId } : {}),
    });
  }

  clearVideo() {
    this.scrubbing = false;
    this.video.hidden = true;
    this.playButton.hidden = false;
    this.video.onloadedmetadata = null;
    this.video.ontimeupdate = null;
    this.video.onended = null;
    this.video.removeAttribute("src");
    this.video.load();
  }

  dateParts(date) {
    const format = new Intl.DateTimeFormat("en-GB", {
      timeZone: this.timeZone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    });
    return Object.fromEntries(format.formatToParts(date).map(({ type, value }) => [type, value]));
  }

  displayDate(day) {
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" })
      .format(new Date(`${day}T12:00:00Z`));
  }

  updateDateLabel() {
    this.dateButton.firstElementChild.textContent = this.displayDate(this.day.value);
  }

  dismissCalendarOutside = (event) => {
    if (!this.calendar || this.calendar.hidden) return;
    const dateField = this.dateButton.closest(".date-field");
    if (!event.composedPath().includes(dateField)) this.closeCalendar(false);
  };

  closeCalendar(restoreFocus = true) {
    this.calendar.hidden = true;
    this.dateButton.setAttribute("aria-expanded", "false");
    if (restoreFocus) this.dateButton.focus();
  }

  toggleCalendar() {
    if (!this.calendar.hidden) {
      this.closeCalendar();
      return;
    }
    const [year, month] = this.day.value.split("-").map(Number);
    this.calendarMonth = new Date(Date.UTC(year, month - 1, 1));
    this.calendar.hidden = false;
    this.dateButton.setAttribute("aria-expanded", "true");
    this.renderCalendar();
    this.calendar.querySelector(".selected")?.focus();
  }

  renderCalendar() {
    const month = this.calendarMonth;
    const year = month.getUTCFullYear();
    const monthIndex = month.getUTCMonth();
    const monthLabel = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
    this.calendar.innerHTML = `
      <div class="calendar-header">
        <button type="button" data-month="-1" aria-label="Previous month"><ha-icon icon="mdi:chevron-left"></ha-icon></button>
        <strong></strong>
        <button type="button" data-month="1" aria-label="Next month"><ha-icon icon="mdi:chevron-right"></ha-icon></button>
      </div>
      <div class="calendar-grid"></div>`;
    this.calendar.querySelector("strong").textContent = monthLabel.format(month);
    for (const button of this.calendar.querySelectorAll("[data-month]")) {
      button.onclick = () => {
        const step = Number(button.dataset.month);
        this.calendarMonth = new Date(Date.UTC(year, monthIndex + step, 1));
        this.renderCalendar();
        this.calendar.querySelector(`[data-month="${step}"]`).focus();
      };
    }
    const grid = this.calendar.querySelector(".calendar-grid");
    const weekday = new Intl.DateTimeFormat(undefined, { weekday: "short", timeZone: "UTC" });
    for (let index = 0; index < 7; index++) {
      const name = document.createElement("span");
      name.className = "calendar-weekday";
      name.textContent = weekday.format(new Date(Date.UTC(2024, 0, 7 + index)));
      grid.append(name);
    }
    for (let index = 0; index < month.getUTCDay(); index++) {
      grid.append(document.createElement("span"));
    }
    const todayParts = this.dateParts(new Date());
    const today = `${todayParts.year}-${todayParts.month}-${todayParts.day}`;
    const camera = this.camera.value || this.config.entity;
    const days = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    for (let day = 1; day <= days; day++) {
      const iso = new Date(Date.UTC(year, monthIndex, day)).toISOString().slice(0, 10);
      const button = document.createElement("button");
      button.className = "calendar-day";
      button.dataset.date = iso;
      button.type = "button";
      button.textContent = String(day);
      button.disabled = iso > today;
      button.setAttribute("aria-label", this.displayDate(iso));
      button.classList.toggle("selected", iso === this.day.value);
      button.classList.toggle("has-recordings", this.recordedDays.get(`${camera}:${iso}`) === true);
      button.onclick = () => {
        this.day.value = iso;
        this.updateDateLabel();
        this.closeCalendar();
        this.load();
      };
      grid.append(button);
    }
    this.prefetchCalendar(month.toISOString().slice(0, 10));
  }

  async prefetchCalendar(day) {
    const camera = this.camera.value || this.config.entity;
    if (!camera) return;
    const month = day.slice(0, 7);
    const key = `${camera}:${month}`;
    const fetched = this.calendarMonths.get(key);
    if (fetched === Infinity || (fetched && Date.now() - fetched < 300000)) return;
    this.calendarMonths.set(key, Infinity);
    try {
      const { days } = await this.connection.sendMessagePromise({
        type: "alarmdotcom_recordings/clips", entity_id: camera, day, page: 1, calendar: true,
      });
      this.calendarMonths.set(key, Date.now());
      const recorded = new Set(days);
      for (const dateKey of this.recordedDays.keys()) {
        if (dateKey.startsWith(`${key}-`) && dateKey !== `${camera}:${this.day.value}`) {
          this.recordedDays.delete(dateKey);
        }
      }
      for (const date of recorded) this.recordedDays.set(`${camera}:${date}`, true);
      if (!this.calendar.hidden && camera === (this.camera.value || this.config.entity) &&
          this.calendarMonth.toISOString().startsWith(month)) {
        for (const button of this.calendar.querySelectorAll("[data-date]")) {
          button.classList.toggle("has-recordings", this.recordedDays.get(`${camera}:${button.dataset.date}`) === true);
        }
      }
    } catch {
      this.calendarMonths.delete(key);
    }
  }

  async load(saved) {
    const id = ++this.requestId;
    this.navigationReady = false;
    clearTimeout(this.wheelTimer);
    this.wheelTime = null;
    this.clearVideo();
    this.timeline.replaceChildren();
    this.detections.replaceChildren();
    this.clips = [];
    this.updateDetectionNavigation();
    this.playButton.disabled = true;
    this.status.textContent = "Loading recordings…";
    this.setRecordingSource();
    if (!this.day.value) {
      this.status.textContent = "Choose a day.";
      return;
    }
    try {
      if (this.config.useCameraPicker && !this.camera.options.length) {
        const cameras = await this.connection.sendMessagePromise({ type: "alarmdotcom_recordings/cameras" });
        if (id !== this.requestId) return;
        for (const camera of cameras) this.camera.add(new Option(camera.name, camera.entity_id));
        this.root.querySelector("#camera-picker").hidden = cameras.length < 2;
        this.root.querySelector(".toolbar").toggleAttribute("data-single", cameras.length < 2);
        if (!this.camera.value) {
          this.status.textContent = "No Alarm.com or TELUS cameras are available.";
          return;
        }
      }
      if (saved?.camera && [...this.camera.options].some(option => option.value === saved.camera)) {
        this.camera.value = saved.camera;
      }
      this.prefetchCalendar(this.day.value);
      void this.loadUsage();
      const clips = [];
      for (let page = 1; page <= 1000; page++) {
        const result = await this.call(page);
        if (id !== this.requestId) return;
        if (page === 1) this.setRecordingSource(result.onboard_status);
        clips.push(...result.clips.map(clip => ({ ...clip, page })));
        if (!result.has_more) break;
      }
      if (id !== this.requestId) return;
      this.clips = clips.sort((first, second) => Date.parse(first.timestamp) - Date.parse(second.timestamp));
      this.recordedDays.set(`${this.camera.value || this.config.entity}:${this.day.value}`, this.clips.length > 0);
      for (const [index, clip] of this.clips.entries()) {
        const date = new Date(clip.timestamp);
        const valid = clip.timestamp && !Number.isNaN(date.valueOf());
        if (valid) this.addRange(index, date, clip);
      }
      this.playButton.disabled = !this.clips.length;
      this.updateDetectionNavigation();
      this.status.textContent = this.clips.length ? "" : "No saved clips for this day.";
      const latest = this.clips.reduce((current, clip) =>
        clip.end > Math.max(0, clip.start) && (!current || clip.end > current.end) ? clip : current, null);
      this.navigationReady = true;
      const restore = saved?.day === this.day.value && saved.camera === this.camera.value;
      this.setTime(restore && Number.isFinite(saved.time) ? saved.time : latest ? Math.max(0, latest.start) : 43200);
      if (restore && saved.playback && Number.isFinite(saved.playback.offset)) {
        const clip = this.clips.findIndex(candidate => candidate.id === saved.playback.id && Number.isFinite(candidate.start));
        if (clip >= 0) {
          void this.play(clip, saved.playback.offset, saved.playback.playing === true);
          return;
        }
      }
      this.saveNavigation();
      if (restore && saved.playAtAnchor && this.clips.length) this.playAt(saved.time);
    } catch {
      if (id === this.requestId) this.status.textContent = "Could not load recordings. Select Refresh to retry.";
    }
  }

  async loadUsage() {
    const label = this.root.querySelector("#clip-usage");
    const progress = this.root.querySelector("#clip-quota-progress");
    if (!this.config.useCameraPicker || !this.canReadUsage) return;
    const request = (this.usageRequest ?? 0) + 1;
    this.usageRequest = request;
    label.hidden = true;
    progress.hidden = true;
    try {
      const { used, limit } = await this.connection.sendMessagePromise({
        type: "alarmdotcom_recordings/clips", entity_id: this.camera.value,
        day: this.day.value, page: 1, usage: true,
      });
      if (request !== this.usageRequest) return;
      const percent = (100 * used / limit).toLocaleString(undefined, { maximumFractionDigits: 1 });
      label.textContent = `Monthly uploads: ${used.toLocaleString()} of ${limit.toLocaleString()} clips (${percent}%)`;
      if (used >= limit) label.textContent += " · Limit reached";
      else if (used / limit >= 0.8) label.textContent += " · Near limit";
      progress.max = limit;
      progress.value = Math.min(used, limit);
      progress.toggleAttribute("data-warning", used / limit >= 0.8);
      progress.hidden = false;
      label.hidden = false;
    } catch {
      if (request !== this.usageRequest) return;
      label.textContent = "Monthly upload usage unavailable";
      label.hidden = false;
    }
  }

  setRecordingSource(status) {
    const descriptions = {
      no_card: "Cloud recordings · No SD card detected",
      no_schedule: "Cloud recordings · Onboard recording has no schedule",
      unsupported: "Cloud recordings · Onboard recording unavailable",
      configured: "Cloud recordings · Smart View available in TELUS",
    };
    this.root.querySelector("#recording-source").textContent =
      descriptions[status] || "Saved cloud recordings";
    this.root.querySelector("#smart-view").hidden = status !== "configured";
  }

  addRange(index, date, clip) {
    const duration = Math.max(Number(clip.duration_ms) / 1000 || 1, 1);
    const offset = Number(clip.detection_offset_seconds);
    clip.offset = Number.isFinite(offset) && offset >= 0 && offset < duration ? offset : 0;
    // TELUS timestamps the end of the clip and supplies the detection offset separately.
    const detectionDate = new Date(date.valueOf()
      - (clip.timestamp_is_end ? (duration - clip.offset) * 1000 : 0));
    const { year, month, day, hour, minute, second } = this.dateParts(detectionDate);
    const localDay = Date.UTC(Number(year), Number(month) - 1, Number(day));
    const selectedDay = Date.parse(`${this.day.value}T00:00:00Z`);
    const seconds = (localDay - selectedDay) / 1000
      + Number(hour) * 3600 + Number(minute) * 60 + Number(second)
      + detectionDate.getUTCMilliseconds() / 1000;
    clip.detectionTime = seconds;
    clip.start = seconds - clip.offset;
    clip.end = Math.min(86400, clip.start + duration);
    const range = document.createElement("button");
    range.type = "button";
    range.className = "range";
    range.dataset.index = index;
    const start = Math.max(0, clip.start);
    if (clip.end <= start) return;
    const label = `${this.formatTime(detectionDate, this.timeZone)} · ${clip.title}`;
    range.style.left = `${start / 864}%`;
    range.style.width = `${(clip.end - start) / 864}%`;
    range.title = label;
    range.setAttribute("aria-label", label);
    range.setAttribute("aria-pressed", "false");
    range.onclick = () => this.play(index, start - clip.start);
    this.timeline.append(range);
    if (seconds < 0 || seconds >= 86400) return;
    for (const [i, category] of (clip.detections ?? []).entries()) {
      const marker = document.createElement("button");
      const detail = DETECTIONS[category];
      if (!detail) continue;
      marker.type = "button";
      marker.className = "detection-marker";
      marker.style.cssText = `left:${seconds / 864}%;top:${3 + i * 3}px;--detection-color:${detail.color};padding:0;border:0`;
      marker.title = `${detail.label} detection · ${label}`;
      marker.setAttribute("aria-label", marker.title);
      marker.onclick = () => this.play(index, clip.offset);
      this.detections.append(marker);
    }
  }

  setupTimeline() {
    const ruler = this.ruler;
    const content = ruler.querySelector(".time-ruler-content");
    for (let hour = 0; hour <= 24; hour++) {
      const tick = document.createElement("span");
      tick.className = "timeline-hour";
      tick.style.left = `${hour / 24 * 100}%`;
      content.append(tick);
    }
    this.updateHourLabels();
    const scrollWidth = () => this.timelineWidth();
    const atPlayhead = () => this.timeAtPlayhead();
    let pointer;
    let lastDrag = 0;
    ruler.onscroll = () => {
      if (ruler.scrollLeft !== this.playheadPosition) content.style.translate = "";
      this.updateClock(atPlayhead());
    };
    ruler.onwheel = (event) => {
      const delta = event.deltaX || (event.shiftKey ? event.deltaY : 0);
      if (!delta || event.ctrlKey || ruler.dataset.dragging) return;
      event.preventDefault();
      this.beginScrub();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? ruler.clientWidth : 1;
      this.wheelTime = (this.wheelTime ?? atPlayhead()) + delta * unit * 86400 / scrollWidth();
      this.setTime(this.wheelTime);
      clearTimeout(this.wheelTimer);
      this.wheelTimer = setTimeout(() => {
        const time = this.wheelTime;
        this.wheelTime = null;
        this.seekTimeline(time, true);
      }, 250);
    };
    ruler.onpointerdown = (event) => {
      if (event.button !== 0) return;
      pointer = { id: event.pointerId, x: event.clientX, time: atPlayhead() };
    };
    ruler.onpointermove = (event) => {
      if (pointer?.id !== event.pointerId) return;
      const delta = pointer.x - event.clientX;
      if (!ruler.dataset.dragging && Math.abs(delta) < 4) return;
      if (!ruler.dataset.dragging) {
        ruler.dataset.dragging = "true";
        ruler.setPointerCapture(event.pointerId);
        this.beginScrub();
      }
      pointer.target = pointer.time + delta * 86400 / scrollWidth();
      this.setTime(pointer.target);
    };
    ruler.onpointerup = (event) => {
      if (pointer?.id !== event.pointerId) return;
      const target = pointer.target;
      pointer = null;
      if (!ruler.dataset.dragging) return;
      delete ruler.dataset.dragging;
      lastDrag = performance.now();
      this.seekTimeline(target, true);
    };
    ruler.onpointercancel = () => {
      pointer = null;
      delete ruler.dataset.dragging;
    };
    ruler.onclick = (event) => {
      if (event.target.closest("button") || performance.now() - lastDrag < 120) return;
      const bounds = ruler.getBoundingClientRect();
      const point = ruler.scrollLeft + event.clientX - bounds.left - bounds.width / 2;
      this.playAt(point / scrollWidth() * 86400);
    };
    ruler.onkeydown = (event) => {
      const step = { ArrowLeft: -600, ArrowRight: 600, PageDown: -3600, PageUp: 3600 }[event.key];
      if (step && event.target === ruler) {
        event.preventDefault();
        this.beginScrub();
        this.seekTimeline(atPlayhead() + step, false);
      } else if (event.key === "Enter" && event.target === ruler) {
        event.preventDefault();
        this.playAt(atPlayhead());
      }
    };
  }

  beginScrub() {
    clearTimeout(this.wheelTimer);
    if (!this.scrubbing && this.clips?.length) ++this.requestId;
    this.scrubbing = true;
    this.video.pause();
    this.playButton.disabled = !this.clips?.length;
  }

  seekTimeline(seconds, autoplay) {
    if (!Number.isFinite(seconds)) return;
    if (seconds >= 0 && seconds < 86400) {
      if (autoplay) this.playAt(seconds);
      else this.setTime(seconds);
      return;
    }
    const dayOffset = Math.floor(seconds / 86400);
    const day = new Date(Date.parse(`${this.day.value}T00:00:00Z`) + dayOffset * 86400000)
      .toISOString().slice(0, 10);
    const today = this.dateParts(new Date());
    if (day > `${today.year}-${today.month}-${today.day}`) {
      this.setTime(86400);
      return;
    }
    this.day.value = day;
    this.updateDateLabel();
    void this.load({ camera: this.camera.value, day, time: seconds - dayOffset * 86400, playAtAnchor: autoplay });
  }

  setupDetections() {
    const legend = this.root.querySelector(".timeline-legend");
    for (const [category, { label, color }] of Object.entries(DETECTIONS)) {
      const button = document.createElement("button");
      const marker = document.createElement("b");
      button.type = "button";
      button.dataset.category = category;
      button.style.setProperty("--detection-color", color);
      button.title = `Jump between ${label.toLowerCase()} detections`;
      button.setAttribute("aria-pressed", String(category === this.selectedDetection));
      button.append(marker, label);
      button.onclick = () => {
        this.selectedDetection = category;
        for (const option of legend.querySelectorAll("button")) {
          option.setAttribute("aria-pressed", String(option === button));
        }
        this.root.querySelector("#detection-label").textContent = `${label} detection`;
        this.updateDetectionNavigation();
      };
      legend.append(button);
    }
    this.root.querySelector("#previous-detection").onclick = () => this.jumpDetection(-1);
    this.root.querySelector("#next-detection").onclick = () => this.jumpDetection(1);
    this.root.querySelector("#zoom-out").onclick = () => this.zoomBy(0.5);
    this.root.querySelector("#zoom-in").onclick = () => this.zoomBy(2);
    this.updateDetectionNavigation();
  }

  matchingDetections() {
    return (this.clips ?? []).filter(clip =>
      clip.detectionTime >= 0 && clip.detectionTime < 86400 &&
      clip.end > Math.max(0, clip.start) && clip.detections?.includes(this.selectedDetection));
  }

  detectionTargets(at) {
    let previous;
    let next;
    for (const clip of this.matchingDetections()) {
      const time = clip.detectionTime;
      if (time < at && (!previous || time > previous.detectionTime)) previous = clip;
      if (time > at && (!next || time < next.detectionTime)) next = clip;
    }
    return { previous, next };
  }

  updateDetectionNavigation(at = this.timeAtPlayhead()) {
    const { previous, next } = this.detectionTargets(at);
    this.root.querySelector("#previous-detection").disabled = !previous;
    this.root.querySelector("#next-detection").disabled = !next;
  }

  jumpDetection(direction) {
    const { previous, next } = this.detectionTargets(this.timeAtPlayhead());
    const target = direction < 0 ? previous : next;
    if (!target) return;
    this.setTime(target.detectionTime);
    this.play(this.clips.indexOf(target), target.offset);
  }

  zoomBy(factor) {
    const at = this.timeAtPlayhead();
    this.zoom = Math.min(16, Math.max(0.5, this.zoom * factor));
    const content = this.ruler.querySelector(".time-ruler-content");
    content.style.width = `${2880 * this.zoom}px`;
    content.style.backgroundSize = `${120 * this.zoom}px 8px`;
    this.setTime(at);
  }

  formatTime(date, timeZone = "UTC", hourOnly = false) {
    const hourCycle = { am_pm: "h12", "12": "h12", "24": "h23" }[this.timeFormat];
    return new Intl.DateTimeFormat(this.timeLanguage, {
      timeZone, hour: "numeric", hourCycle,
      ...(hourOnly ? {} : { minute: "2-digit", second: "2-digit" }),
    }).format(date);
  }

  updateHourLabels() {
    const ticks = this.ruler?.querySelectorAll(".timeline-hour") ?? [];
    for (const [hour, tick] of ticks.entries()) {
      tick.textContent = this.formatTime(new Date(hour * 3600000), "UTC", true);
    }
  }

  updateClock(seconds) {
    const rounded = Math.min(86400, Math.max(0, Math.floor(seconds)));
    const clock = this.formatTime(new Date(rounded * 1000));
    this.root.querySelector("#timeline-clock").textContent = clock;
    this.ruler.setAttribute("aria-valuenow", String(rounded));
    this.ruler.setAttribute("aria-valuetext", clock);
    this.updateDetectionNavigation(seconds);
  }

  setTime(seconds) {
    const value = Math.max(0, Math.min(86400, seconds));
    const position = value / 86400 * this.timelineWidth();
    this.ruler.scrollLeft = position;
    this.playheadPosition = this.ruler.scrollLeft;
    this.playheadTime = value;
    this.ruler.querySelector(".time-ruler-content").style.translate =
      `${this.playheadPosition - position}px`;
    this.updateClock(value);
  }

  timelineWidth() {
    return this.ruler.querySelector(".time-ruler-content").offsetWidth;
  }

  timeAtPlayhead() {
    if (this.ruler.scrollLeft === this.playheadPosition) return this.playheadTime;
    return this.ruler.scrollLeft / Math.max(1, this.timelineWidth()) * 86400;
  }

  playAt(seconds) {
    seconds = Math.max(0, Math.min(86400, seconds));
    let index = this.clips.findLastIndex(clip => clip.start <= seconds && seconds < clip.end);
    if (index < 0) {
      let distance = Infinity;
      for (const [candidate, clip] of this.clips.entries()) {
        const start = Math.max(0, clip.start);
        if (!(clip.end > start)) continue;
        const boundary = Math.max(start, Math.min(seconds, clip.end - 0.1));
        if (Math.abs(seconds - boundary) < distance) {
          distance = Math.abs(seconds - boundary);
          index = candidate;
        }
      }
      if (index >= 0) {
        const clip = this.clips[index];
        seconds = Math.max(0, clip.start, Math.min(seconds, clip.end - 0.1));
      }
    }
    this.setTime(seconds);
    if (index >= 0) {
      this.play(index, seconds - this.clips[index].start);
      return;
    }
    ++this.requestId;
    this.clearVideo();
    this.playButton.disabled = true;
    this.status.textContent = "No recording at this time. Choose a recorded range.";
  }

  nextClipIndex(index) {
    const start = this.clips[index].start;
    let next = -1;
    for (const range of this.timeline.children) {
      const candidate = Number(range.dataset.index);
      const candidateStart = this.clips[candidate].start;
      if (candidateStart < start || (candidateStart === start && candidate <= index)) continue;
      if (next < 0 || candidateStart < this.clips[next].start) next = candidate;
    }
    return next;
  }

  async play(index, offset = 0, autoplay = true) {
    const clip = this.clips?.[index];
    if (!clip) return;
    clearTimeout(this.wheelTimer);
    this.wheelTime = null;
    const id = ++this.requestId;
    this.clearVideo();
    for (const range of this.timeline.children) {
      range.setAttribute("aria-pressed", String(Number(range.dataset.index) === index));
    }
    this.playButton.disabled = true;
    this.status.textContent = "Loading clip…";
    try {
      const result = await this.call(clip.page, clip.id);
      if (id !== this.requestId) return;
      this.video.onloadedmetadata = () => {
        if (offset > 0 && Number.isFinite(this.video.duration)) {
          this.video.currentTime = Math.min(offset, Math.max(0, this.video.duration - 0.1));
        }
      };
      this.video.src = result.url;
      this.video.hidden = false;
      this.playButton.hidden = true;
      this.setTime((clip.start ?? 0) + offset);
      this.video.ontimeupdate = () => {
        if (id === this.requestId && !this.scrubbing && !this.ruler.dataset.dragging) {
          this.setTime(clip.start + this.video.currentTime);
        }
      };
      this.video.onended = () => {
        if (id !== this.requestId || this.scrubbing || this.ruler.dataset.dragging) return;
        const next = this.nextClipIndex(index);
        if (next >= 0) this.play(next, Math.max(0, -this.clips[next].start));
      };
      this.status.textContent = "";
      if (!autoplay) return;
      try {
        await this.video.play();
      } catch (error) {
        if (id === this.requestId && error.name === "NotAllowedError") {
          this.status.textContent = "Press play on the video to start playback.";
        }
      }
    } catch {
      if (id === this.requestId) this.status.textContent = "Clip unavailable. Refresh the list and try again.";
    } finally {
      if (id === this.requestId) this.playButton.disabled = false;
    }
  }

  getCardSize() { return 4; }
}

class AlarmRecordingsPanel extends AlarmRecordingsCard {
  set panel(panel) {
    this.panelTitle = panel?.config?.title;
    this.updateTitle();
  }

  updateTitle() {
    const heading = this.root?.querySelector("h1");
    if (heading && this.panelTitle) heading.textContent = this.panelTitle;
  }

  connectedCallback() {
    if (!this.config) {
      this.setConfig({ entity: "camera.panel", useCameraPicker: true });
    }
    this.updateTitle();
    super.connectedCallback();
  }
}

if (!customElements.get("alarm-recordings-card")) {
  customElements.define("alarm-recordings-card", AlarmRecordingsCard);
}
// Custom element registrations survive panel reloads, so every asset revision gets its own tag.
const panelRevision = new URL(import.meta.url).pathname.match(/alarm-recordings-card-([a-f0-9]{12})\.js$/)?.[1];
if (panelRevision) {
  const panelTag = `alarm-recordings-panel-${panelRevision}`;
  if (!customElements.get(panelTag)) customElements.define(panelTag, AlarmRecordingsPanel);
}
window.customCards = window.customCards || [];
if (!window.customCards.some(card => card.type === "alarm-recordings-card")) {
  window.customCards.push({
    type: "alarm-recordings-card",
    name: "TELUS Recordings",
    description: "Browse and play saved clips for an Alarm.com or TELUS SmartHome Security camera",
  });
}
