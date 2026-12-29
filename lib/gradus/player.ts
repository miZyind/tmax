import { createMetronome } from '@/lib/gradus/metronome';
import {
  TOLERANCE,
  bandOf,
  buildTimeline,
  countBeats,
  countIn,
  cursorX,
  eventAt,
  litAt,
  loopRange,
  nearestColumn,
  rowPads,
} from '@/lib/gradus/timeline';

import type { Piece } from '@/lib/gradus/model';
import type { Piano } from '@/lib/gradus/piano';
import type { Loop, Timeline } from '@/lib/gradus/timeline';

export interface PlayerState {
  ready: boolean;
  failed: boolean;
  playing: boolean;
  speed: number;
  metro: boolean;
  solo: boolean;
  loop: Loop;
  picking: boolean;
  first: number | null;
  hover: number | null;
  measure: number;
  lit: string;
  wide: boolean;
  countdown: number | null;
}

export interface Source {
  currentTime: number;
  playbackRate: number;
  muted: boolean;
  readonly paused: boolean;
  readonly ended: boolean;
  readonly duration: number;
  readonly readyState: number;
  readonly error: object | null;
  play: () => Promise<void>;
  pause: () => void;
  addEventListener: (
    type: string,
    listener: () => void,
    options?: AddEventListenerOptions,
  ) => void;
}

export interface PlayerParts {
  audio: HTMLAudioElement;
  piano: Piano | null;
  stage: HTMLElement;
  sheet: HTMLElement;
  page: HTMLElement;
  cursor: HTMLElement;
  keys: HTMLElement;
  dock: HTMLElement;
  rail: HTMLElement;
  veil: HTMLElement;
}

export interface Scale {
  zoom: number;
  min: number;
}

export interface Player {
  timeline: Timeline;
  subscribe: (listener: () => void) => () => void;
  getState: () => PlayerState;
  getScale: () => Scale;
  togglePlay: () => void;
  toggleMetro: () => void;
  toggleLoop: () => void;
  back: () => void;
  slower: () => void;
  faster: () => void;
  zoom: (zoom: number) => void;
  settle: () => void;
  tap: (measure: number, clientX: number | null) => void;
  hover: (measure: number, clientX: number) => void;
  destroy: () => void;
}

interface Settings {
  piece: string;
  zoom: number | null;
  speed: number;
  metro: boolean;
  solo: boolean;
  loop: Loop;
}

interface View {
  zoom: number | null;
  current: number;
  waiting: boolean;
  beats: number;
  ahead: number;
  pan: Pan | null;
  followAfter: number;
  held: boolean;
  resume: boolean;
  count: ReturnType<typeof setTimeout>[];
  counted: number;
  origin: number | null;
  prime: Moment | null;
  asked: Moment | null;
  latency: number;
  pinch: number | null;
  touch: { span: number; zoom: number } | null;
  frame: number;
  saving: ReturnType<typeof setTimeout> | undefined;
  flashing: ReturnType<typeof setTimeout> | undefined;
}

type Gesture = Event & { scale: number; clientX: number; clientY: number };

interface Spot {
  x: number;
  y: number;
}

interface Moment {
  wall: number;
  position: number;
}

interface Corner {
  left: number;
  top: number;
}

interface Pan {
  from: Corner;
  to: Corner;
  start: number;
}

export const SPEED_MIN = 0.8;
export const SPEED_MAX = 1.2;

const SETTINGS_KEY = 'gradus-settings';
const MENU_SELECTOR = '[role=dialog]';
const SLIDER_SELECTOR = 'input[type=range]';
const PORTRAIT_QUERY = '(orientation: portrait)';
const HALF = 2;
const ZOOM_FIT = 1;
const READABLE_WIDTH = 1280;
const STAGE_PAD = 12;
const NARROWEST = 200;
const SPEED_STEP = 0.05;
const PIANO_MIN_WIDTH = 832;
const KEYS_MIN_WIDTH = 320;
const CURSOR_WIDTH = 0.4;
const PAUSED_LEAD = 0.08;
const SEEK_LEAD = 0.06;
const LOOP_SLACK = 0.02;
const LOOP_REWIND = 0.5;
const LOOP_NEAR_END = 0.1;
const END_SLACK = 0.05;
const FOLLOW_PAUSE = 2500;
const FOLLOW_MARGIN = 4;
const FOLLOW_GAP = 8;
const PAN_TIME = 200;
const PAN_LEAD = 0.3;
const PAN_EASE = 3;
const TICK = 80;
const BEAT_FLASH = 110;
const SAVE_DELAY = 300;
const WHEEL_LIMIT = 30;
const WHEEL_LINE = 16;
const WHEEL_RATE = 0.01;
const PINCH_FINGERS = 2;
const COUNT_IN = 3;
const START_LATENCY = 0.05;
const LATENCY_LIMIT = 0.3;
const LATENCY_SETTLE = 0.5;
const PRIME_LIMIT = 1;
const MILLISECONDS = 1000;

function isLoop(loop: Partial<Loop> | undefined, count: number): loop is Loop {
  const { on, start, end } = loop ?? {};

  return (
    typeof on === 'boolean' &&
    Number.isInteger(start) &&
    Number.isInteger(end) &&
    Number(start) >= 0 &&
    Number(start) <= Number(end) &&
    Number(end) < count
  );
}

function readSettings(piece: string, count: number): Settings {
  const fallback: Settings = {
    piece,
    zoom: null,
    speed: 1,
    metro: false,
    solo: false,
    loop: { on: false, start: 0, end: count - 1 },
  };

  try {
    const saved = JSON.parse(
      localStorage.getItem(SETTINGS_KEY) ?? '{}',
    ) as Partial<Settings>;
    const { zoom, speed } = saved;

    return {
      piece,
      zoom:
        typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0
          ? zoom
          : null,
      speed:
        typeof speed === 'number' && speed >= SPEED_MIN && speed <= SPEED_MAX
          ? speed
          : fallback.speed,
      metro: saved.metro === true,
      solo: saved.metro === true && saved.solo === true,
      loop:
        saved.piece === piece && isLoop(saved.loop, count)
          ? saved.loop
          : fallback.loop,
    };
  } catch {
    return fallback;
  }
}

function writeSettings(settings: Settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));

    return true;
  } catch {
    return false;
  }
}

function fingerSpan({ touches }: TouchEvent) {
  const [first, second] = [touches[0], touches[1]];

  return Math.hypot(
    first.clientX - second.clientX,
    first.clientY - second.clientY,
  );
}

export function createIdlePlayer(): Player {
  const state: PlayerState = {
    ready: false,
    failed: false,
    playing: false,
    speed: 1,
    metro: false,
    solo: false,
    loop: { on: false, start: 0, end: 0 },
    picking: false,
    first: null,
    hover: null,
    measure: 0,
    lit: '',
    wide: true,
    countdown: null,
  };
  const scale: Scale = { zoom: ZOOM_FIT, min: ZOOM_FIT };
  const idle = () => undefined;

  return {
    timeline: { events: [], index: [], beats: [], notes: [], end: 0 },
    subscribe: () => idle,
    getState: () => state,
    getScale: () => scale,
    togglePlay: idle,
    toggleMetro: idle,
    toggleLoop: idle,
    back: idle,
    slower: idle,
    faster: idle,
    zoom: idle,
    settle: idle,
    tap: idle,
    hover: idle,
    destroy: idle,
  };
}

export function createPlayer(piece: Piece, parts: PlayerParts): Player {
  const { piano, stage, sheet, page, cursor, keys, dock, rail, veil } = parts;
  const audio: Source = piano ?? parts.audio;
  const timeline = buildTimeline(piece);
  const { events } = timeline;
  const metronome = createMetronome(timeline.beats);
  const signature = `${piece.title}:${events.length}:${piece.end}`;
  const saved = readSettings(signature, events.length);
  const listeners = new Set<() => void>();
  const abort = new AbortController();
  const { signal } = abort;
  const pads = rowPads(piece);
  const view: View = {
    zoom: saved.zoom,
    current: -1,
    waiting: false,
    beats: 0,
    ahead: 0,
    pan: null,
    followAfter: 0,
    held: false,
    resume: false,
    count: [],
    counted: -1,
    origin: null,
    prime: null,
    asked: null,
    latency: piano ? 0 : START_LATENCY,
    pinch: null,
    touch: null,
    frame: 0,
    saving: undefined,
    flashing: undefined,
  };
  let state: PlayerState = {
    ready: false,
    failed: false,
    playing: false,
    speed: saved.speed,
    metro: saved.metro,
    solo: saved.solo,
    loop: saved.loop,
    picking: false,
    first: null,
    hover: null,
    measure: 0,
    lit: '',
    wide: false,
    countdown: null,
  };
  let extent: Scale = { zoom: ZOOM_FIT, min: ZOOM_FIT };

  const set = (patch: Partial<PlayerState>) => {
    const next = { ...state, ...patch };
    const keysOf = Object.keys(patch) as (keyof PlayerState)[];

    if (keysOf.some((key) => next[key] !== state[key])) {
      state = next;
      listeners.forEach((listener) => listener());
    }
  };
  const save = () =>
    writeSettings({
      piece: signature,
      zoom: view.zoom,
      speed: state.speed,
      metro: state.metro,
      solo: state.solo,
      loop: state.loop,
    });
  const range = () => loopRange(timeline, state.loop);
  const isCounting = () => view.count.length > 0 || view.prime !== null;
  const isActive = () => !audio.paused || isCounting();
  const moment = (): Moment => ({
    wall: performance.now(),
    position: audio.currentTime,
  });
  const syncPlaying = () => set({ playing: isActive() });
  const sight = () => {
    const { top, left } = stage.getBoundingClientRect();
    const width = stage.clientWidth;
    const height = stage.clientHeight - dock.offsetHeight;

    return {
      top,
      left,
      width,
      height,
      right: left + width,
      bottom: top + height,
    };
  };
  const foot = () => (rail.offsetWidth ? STAGE_PAD : 0);
  const fitWidth = () =>
    Math.max(
      NARROWEST,
      stage.clientWidth -
        HALF * STAGE_PAD -
        (rail.offsetWidth ? rail.offsetWidth + STAGE_PAD : 0),
    );
  const moor = (isGliding: boolean) => {
    const frame = stage.getBoundingClientRect();
    const edge =
      Math.max(
        sheet.getBoundingClientRect().right,
        keys.getBoundingClientRect().right,
      ) + STAGE_PAD;
    const limit = frame.left + stage.clientWidth - rail.offsetWidth - STAGE_PAD;

    rail.style.transition = isGliding ? '' : 'none';
    rail.style.translate = `${Math.min(edge, limit) - frame.left}px`;
  };
  const minZoom = () =>
    Math.min(
      ZOOM_FIT,
      (sight().height - STAGE_PAD - foot()) /
        ((fitWidth() * piece.height) / piece.width),
    );
  const maxZoom = () =>
    rail.offsetWidth
      ? ZOOM_FIT
      : Math.max(ZOOM_FIT, READABLE_WIDTH / fitWidth());
  const layout = () => {
    const fit = fitWidth();
    const min = minZoom();
    const zoom = Math.min(maxZoom(), Math.max(view.zoom ?? ZOOM_FIT, min));
    const width = Math.floor(fit * zoom);
    const isUpright = !rail.offsetWidth && matchMedia(PORTRAIT_QUERY).matches;
    const keysWidth = isUpright
      ? fit
      : Math.min(fit, Math.max(width, KEYS_MIN_WIDTH));
    const inset = STAGE_PAD + Math.max(0, fit - width) / HALF;

    view.zoom = zoom;
    view.pan = null;
    sheet.style.width = `${width}px`;
    sheet.style.margin = `${STAGE_PAD}px ${STAGE_PAD}px ${foot()}px ${inset}px`;
    dock.style.width = `${stage.clientWidth}px`;
    keys.style.width = `${keysWidth}px`;
    keys.style.translate = '';

    const paper = sheet.getBoundingClientRect();
    const board = keys.getBoundingClientRect();
    const shift =
      width > fit
        ? 0
        : (paper.left + paper.right - board.left - board.right) / HALF;

    keys.style.translate = `${shift}px`;
    set({ wide: keysWidth >= PIANO_MIN_WIDTH });

    if (!view.held) {
      moor(false);
    }

    if (zoom !== extent.zoom || min !== extent.min) {
      extent = { zoom, min };
      listeners.forEach((listener) => listener());
    }
  };
  const glide = ({ left, top }: Corner) => {
    const from = { left: stage.scrollLeft, top: stage.scrollTop };
    const to = {
      left: Math.max(0, Math.min(left, stage.scrollWidth - stage.clientWidth)),
      top: Math.max(0, Math.min(top, stage.scrollHeight - stage.clientHeight)),
    };
    const isUnderWay =
      view.pan !== null &&
      Math.abs(view.pan.to.left - to.left) < 1 &&
      Math.abs(view.pan.to.top - to.top) < 1;

    if (!isUnderWay) {
      view.pan = { from, to, start: performance.now() };
    }
  };
  const pan = () => {
    if (view.pan) {
      const { from, to, start } = view.pan;
      const progress = Math.min(1, (performance.now() - start) / PAN_TIME);
      const eased = 1 - (1 - progress) ** PAN_EASE;

      stage.scrollTo({
        left: from.left + (to.left - from.left) * eased,
        top: from.top + (to.top - from.top) * eased,
        behavior: 'instant',
      });

      if (progress === 1) {
        view.pan = null;
      }
    }
  };
  const follow = (force: boolean) => {
    const measure = piece.measures[view.ahead];
    const paper = page.getBoundingClientRect();
    const frame = sight();
    const scale = paper.width / piece.width;
    const aim = view.pan?.to ?? {
      left: stage.scrollLeft,
      top: stage.scrollTop,
    };
    const across = aim.left - stage.scrollLeft;
    const down = aim.top - stage.scrollTop;
    const top = paper.top + (measure.y0 - pads.top) * scale - down;
    const bottom = paper.top + (measure.y1 + pads.bottom) * scale - down;
    const left = paper.left + measure.x0 * scale - across;
    const right = paper.left + measure.x1 * scale - across;
    const isInRow =
      top >= frame.top + FOLLOW_MARGIN &&
      bottom <= frame.bottom - FOLLOW_MARGIN;
    const isInColumn =
      left >= frame.left + FOLLOW_MARGIN &&
      right <= frame.right - FOLLOW_MARGIN;
    const isDue = force || performance.now() >= view.followAfter;

    if (isDue && !(isInRow && isInColumn)) {
      glide({
        top: isInRow
          ? aim.top
          : aim.top +
            top -
            frame.top -
            Math.max(FOLLOW_GAP, (frame.height - (bottom - top)) / HALF),
        left: isInColumn ? aim.left : aim.left + left - frame.left - FOLLOW_GAP,
      });
    }
  };
  const scout = (t: number, index: number) => {
    const lead = t + PAN_LEAD * audio.playbackRate;
    const { loop } = state;
    const wraps = loop.on && lead >= range().end;
    const reached = Math.max(index, eventAt(timeline, lead));

    return audio.paused || view.prime ? index : wraps ? loop.start : reached;
  };
  const drape = () => {
    const paper = page.getBoundingClientRect();
    const frame = sight();
    const left = Math.max(paper.left, frame.left);
    const top = Math.max(paper.top, frame.top);
    const width = Math.min(paper.right, frame.right) - left;
    const height = Math.min(paper.bottom, frame.bottom) - top;

    Object.assign(veil.style, {
      left: `${left - frame.left}px`,
      top: `${top - frame.top}px`,
      width: `${Math.max(0, width)}px`,
      height: `${Math.max(0, height)}px`,
    });
  };
  const flash = (strong: boolean) => {
    cursor.dataset.beat = strong ? 'strong' : 'weak';
    clearTimeout(view.flashing);
    view.flashing = setTimeout(
      () => cursor.removeAttribute('data-beat'),
      BEAT_FLASH,
    );
  };
  const update = (force: boolean) => {
    const now = audio.currentTime;
    const t = now + (audio.paused ? PAUSED_LEAD : 0);
    const { loop } = state;
    const isLeadIn =
      loop.on && t < events[loop.start].t && t >= range().start - LOOP_SLACK;
    const index = isLeadIn ? loop.start : eventAt(timeline, t);
    const waiting = t + TOLERANCE < events[0].t;
    const moved = index !== view.current || waiting !== view.waiting;
    const half = (piece.noteWidth * CURSOR_WIDTH) / HALF;
    const x = cursorX(piece, timeline, index, now);
    const beats = countBeats(timeline, now);
    const sighted = events[scout(t, index)].measure;
    const turned = sighted !== view.ahead;

    view.current = index;
    view.ahead = sighted;
    view.waiting = waiting;
    cursor.toggleAttribute('data-wait', waiting);
    Object.assign(
      cursor.style,
      bandOf(piece, piece.measures[events[index].measure], x - half, x + half),
    );
    set({
      measure: events[index].measure,
      lit: litAt(timeline, isLeadIn ? events[index].t : t).join(),
    });

    if (moved || turned || force) {
      follow(force);
    }

    if (
      state.metro &&
      !audio.paused &&
      beats === view.beats + 1 &&
      beats - 1 !== view.counted
    ) {
      flash(timeline.beats[beats - 1].strong);
      metronome.strike(beats - 1);
    }

    if (beats > view.counted) {
      view.counted = -1;
    }

    view.beats = beats;
  };
  const play = () => {
    if (state.metro) {
      metronome.wake();
    }

    audio.playbackRate = state.speed;
    audio.play().then(syncPlaying, syncPlaying);
  };
  const forget = () => {
    view.asked = null;
  };
  const gauge = () => {
    const { asked } = view;
    const waited = asked ? (performance.now() - asked.wall) / MILLISECONDS : 0;

    if (asked && waited >= LATENCY_SETTLE) {
      const played = (audio.currentTime - asked.position) / audio.playbackRate;
      const latency = Math.min(LATENCY_LIMIT, Math.max(0, waited - played));

      view.latency = (view.latency + latency) / HALF;
      view.asked = null;
    }
  };
  const quit = () => {
    if (view.origin !== null && (view.prime || audio.paused)) {
      audio.currentTime = view.origin;
    }

    view.origin = null;
    view.count.forEach(clearTimeout);
    view.count = [];
    view.counted = -1;
    view.prime = null;
    view.asked = null;
    audio.muted = state.solo;
    metronome.hush();
    set({ countdown: null });
  };
  const halt = () => {
    quit();
    audio.pause();
    metronome.cancel();
    syncPlaying();
  };
  const count = () => {
    const now = audio.currentTime;
    const rate = state.speed;
    const beats = countIn(timeline, now, COUNT_IN);
    const delay = beats.length
      ? Math.max(0, (now - beats[0].t) / rate - view.latency)
      : 0;
    const clicks = beats.map(({ t, strong }) => ({
      strong,
      after: delay + view.latency + (t - now) / rate,
    }));
    const last = Math.max(delay, ...clicks.map(({ after }) => after));

    view.counted = beats.length
      ? countBeats(timeline, beats[COUNT_IN].t) - 1
      : -1;
    metronome.count(clicks);
    view.count = [
      ...clicks.map(({ after, strong }, index) =>
        setTimeout(
          () =>
            index < COUNT_IN
              ? set({ countdown: COUNT_IN - index })
              : flash(strong),
          after * MILLISECONDS,
        ),
      ),
      setTimeout(() => {
        view.origin = null;
        view.asked = moment();
        play();
      }, delay * MILLISECONDS),
      setTimeout(() => {
        view.count = [];
        set({ countdown: null });
        syncPlaying();
      }, last * MILLISECONDS),
    ];
    syncPlaying();
  };
  const warm = ({ wall, position }: Moment) => {
    const isLate = performance.now() - wall >= PRIME_LIMIT * MILLISECONDS;

    if (audio.paused || isLate || audio.currentTime > position) {
      view.prime = null;
      audio.pause();
      audio.muted = state.solo;
      count();
    }
  };
  const begin = () => {
    view.followAfter = 0;

    if (state.metro && countIn(timeline, audio.currentTime, COUNT_IN).length) {
      metronome.wake();
      view.origin = audio.currentTime;
      view.prime = moment();
      audio.muted = true;
      audio.playbackRate = state.speed;
      audio.play().then(syncPlaying, syncPlaying);
      drape();
      set({ countdown: 0 });
    } else {
      play();
    }
  };
  const recount = (change: () => void, isRestart = false) => {
    const isRestarting =
      isCounting() || (isRestart && state.metro && !audio.paused);

    if (isRestarting) {
      quit();
      audio.pause();
      metronome.cancel();
    }

    change();

    if (isRestarting) {
      begin();
    }
  };
  const seek = (t: number, isRestart = false) =>
    recount(() => {
      forget();
      audio.currentTime = Math.max(0, t);
      update(true);
    }, isRestart);
  const seekEvent = (index: number) =>
    seek(index === 0 ? 0 : events[index].t - SEEK_LEAD);
  const rewind = () => {
    const { start, end } = range();
    const now = audio.currentTime;

    if (
      state.loop.on &&
      (now < start - LOOP_REWIND || now >= end - LOOP_NEAR_END)
    ) {
      seek(start);
    } else if (
      !state.loop.on &&
      (audio.ended || now >= audio.duration - END_SLACK)
    ) {
      audio.currentTime = 0;
    }
  };
  const togglePlay = () => {
    if (state.ready && isActive()) {
      halt();
    } else if (state.ready) {
      rewind();
      begin();
    }
  };
  const tick = () => {
    if (view.prime) {
      warm(view.prime);
    } else if (!audio.paused) {
      if (state.loop.on && audio.currentTime >= range().end) {
        seek(range().start);
      }

      update(false);
      gauge();

      if (state.metro) {
        metronome.schedule(
          audio.currentTime,
          audio.playbackRate,
          Math.max(countBeats(timeline, audio.currentTime), view.counted + 1),
          state.loop.on ? range().end : Infinity,
        );
      }
    }
  };
  const animate = () => {
    pan();
    tick();

    if (state.countdown !== null) {
      drape();
    }

    view.frame = requestAnimationFrame(animate);
  };
  const setSpeed = (speed: number) => {
    const stepped = Math.round(speed / SPEED_STEP) * SPEED_STEP;

    recount(() => {
      set({ speed: Math.min(SPEED_MAX, Math.max(SPEED_MIN, stepped)) });
      audio.playbackRate = state.speed;
      metronome.cancel();
      forget();
      save();
    });
  };
  const zoomTo = (zoom: number, spot: Spot, isHeld = false) => {
    const target = Math.min(maxZoom(), Math.max(minZoom(), zoom));
    const before = sheet.getBoundingClientRect();
    const across = (spot.x - before.left) / before.width;
    const down = (spot.y - before.top) / before.height;

    view.held = isHeld;

    if (target !== view.zoom) {
      view.zoom = target;
      layout();

      const after = sheet.getBoundingClientRect();

      stage.scrollLeft += after.left + across * after.width - spot.x;
      stage.scrollTop += after.top + down * after.height - spot.y;
      view.followAfter = performance.now() + FOLLOW_PAUSE;
      clearTimeout(view.saving);
      view.saving = setTimeout(save, SAVE_DELAY);
      update(false);
    }
  };
  const nearest = (measure: number, clientX: number) => {
    const paper = page.getBoundingClientRect();
    const x = ((clientX - paper.left) / paper.width) * piece.width;

    return timeline.index[measure][nearestColumn(piece.measures[measure], x)];
  };
  const endPicking = () => set({ picking: false, first: null, hover: null });
  const markReady = () => {
    audio.playbackRate = state.speed;
    set({ ready: true });
    update(true);
  };
  const holdFollow = ({ target }: Event) => {
    if (!(target instanceof Node && dock.contains(target))) {
      view.pan = null;
      view.followAfter = performance.now() + FOLLOW_PAUSE;
    }
  };
  const observer = new ResizeObserver(() => {
    view.held = false;
    layout();
    update(false);
  });
  const timer = setInterval(tick, TICK);

  audio.addEventListener('loadedmetadata', markReady, { signal });
  audio.addEventListener('error', () => set({ failed: true }), { signal });
  audio.addEventListener('play', syncPlaying, { signal });
  audio.addEventListener('seeking', metronome.cancel, { signal });

  for (const type of ['seeking', 'waiting', 'pause']) {
    audio.addEventListener(type, forget, { signal });
  }

  audio.addEventListener(
    'pause',
    () => {
      metronome.cancel();
      syncPlaying();
      view.ahead = events[Math.max(0, view.current)].measure;
      follow(true);
    },
    { signal },
  );
  audio.addEventListener(
    'ended',
    () => {
      if (state.loop.on) {
        seek(range().start);
        play();
      } else {
        syncPlaying();
      }
    },
    { signal },
  );
  stage.addEventListener(
    'wheel',
    (event) => {
      if (event.ctrlKey || event.metaKey) {
        const delta = event.deltaMode
          ? event.deltaY * WHEEL_LINE
          : event.deltaY;
        const limited = Math.max(-WHEEL_LIMIT, Math.min(WHEEL_LIMIT, delta));

        event.preventDefault();
        zoomTo((view.zoom ?? ZOOM_FIT) * Math.exp(-limited * WHEEL_RATE), {
          x: event.clientX,
          y: event.clientY,
        });
      }
    },
    { signal, passive: false },
  );
  stage.addEventListener(
    'gesturestart',
    (event) => {
      event.preventDefault();
      view.pinch = view.touch ? null : view.zoom;
    },
    { signal },
  );
  stage.addEventListener(
    'gesturechange',
    (event) => {
      const { scale, clientX, clientY } = event as Gesture;

      event.preventDefault();

      if (view.pinch !== null && !view.touch) {
        zoomTo(view.pinch * scale, { x: clientX, y: clientY });
      }
    },
    { signal },
  );
  stage.addEventListener(
    'gestureend',
    (event) => {
      event.preventDefault();
      view.pinch = null;
    },
    { signal },
  );
  stage.addEventListener(
    'touchstart',
    (event) => {
      view.pinch = null;
      view.touch =
        event.touches.length === PINCH_FINGERS
          ? { span: fingerSpan(event), zoom: view.zoom ?? ZOOM_FIT }
          : null;
    },
    { signal, passive: true },
  );
  stage.addEventListener(
    'touchmove',
    (event) => {
      if (view.touch && event.touches.length === PINCH_FINGERS) {
        const [first, second] = [event.touches[0], event.touches[1]];

        event.preventDefault();
        zoomTo((view.touch.zoom * fingerSpan(event)) / view.touch.span, {
          x: (first.clientX + second.clientX) / HALF,
          y: (first.clientY + second.clientY) / HALF,
        });
      }
    },
    { signal, passive: false },
  );

  for (const type of ['touchend', 'touchcancel'] as const) {
    stage.addEventListener(
      type,
      (event) => {
        if (event.touches.length < PINCH_FINGERS) {
          view.touch = null;
        }
      },
      { signal, passive: true },
    );
  }

  for (const type of ['wheel', 'touchmove', 'pointerdown']) {
    stage.addEventListener(type, holdFollow, { signal, passive: true });
  }

  document.addEventListener(
    'keydown',
    (event) => {
      const steps: Partial<Record<string, number>> = {
        ArrowLeft: -1,
        ArrowRight: 1,
      };
      const step = steps[event.code];
      const target = event.target instanceof Element ? event.target : null;

      if (target?.closest(MENU_SELECTOR)) {
        return;
      }

      if (event.code === 'Space') {
        event.preventDefault();
        togglePlay();
      } else if (event.code === 'Escape' && state.picking) {
        endPicking();
      } else if (
        typeof step === 'number' &&
        !target?.matches(SLIDER_SELECTOR)
      ) {
        const from = events[Math.max(0, view.current)].measure;
        const to = Math.min(
          piece.measures.length - 1,
          Math.max(0, from + step),
        );

        seekEvent(timeline.index[to][0]);
      }
    },
    { signal },
  );
  observer.observe(stage);
  observer.observe(dock);
  observer.observe(rail);
  audio.muted = state.solo;
  layout();
  update(true);
  view.frame = requestAnimationFrame(animate);

  if (audio.error) {
    set({ failed: true });
  } else if (audio.readyState >= HTMLMediaElement.HAVE_METADATA) {
    markReady();
  }

  return {
    timeline,
    togglePlay,
    getState: () => state,
    getScale: () => extent,
    subscribe: (listener) => {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },
    toggleMetro: () => {
      const { metro, solo } = state;

      set({ metro: !metro || !solo, solo: metro && !solo });

      if (state.metro) {
        metronome.wake();
      } else {
        metronome.cancel();
      }

      if (isCounting() && !state.metro) {
        quit();
        play();
      }

      if (!view.prime) {
        audio.muted = state.solo;
      }

      save();
    },
    toggleLoop: () => {
      if (state.picking) {
        endPicking();
      } else if (state.loop.on) {
        set({ loop: { ...state.loop, on: false } });
        save();
      } else {
        view.resume = isActive();
        halt();
        set({ picking: true, first: null, hover: null });
      }
    },
    back: () => seek(state.loop.on ? range().start : 0, true),
    slower: () => setSpeed(state.speed - SPEED_STEP),
    faster: () => setSpeed(state.speed + SPEED_STEP),
    zoom: (zoom) => {
      const { top, left, width, height } = sight();

      zoomTo(zoom, { x: left + width / HALF, y: top + height / HALF }, true);
    },
    settle: () => {
      view.held = false;
      moor(true);
    },
    tap: (measure, clientX) => {
      const index =
        clientX === null
          ? timeline.index[measure][0]
          : nearest(measure, clientX);

      if (!state.picking) {
        seekEvent(index);
      } else if (state.first === null) {
        set({ first: index });
      } else {
        set({
          loop: {
            on: true,
            start: Math.min(state.first, index),
            end: Math.max(state.first, index),
          },
          picking: false,
          first: null,
          hover: null,
        });
        save();
        seek(range().start);

        if (view.resume) {
          begin();
        }
      }
    },
    hover: (measure, clientX) => {
      if (state.picking) {
        set({ hover: nearest(measure, clientX) });
      }
    },
    destroy: () => {
      abort.abort();
      observer.disconnect();
      clearInterval(timer);
      clearTimeout(view.saving);
      clearTimeout(view.flashing);
      cancelAnimationFrame(view.frame);
      quit();
      audio.pause();
      metronome.close();
      listeners.clear();
    },
  };
}
