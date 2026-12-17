import './control.scss';
import { SyncManager, type RoomState } from './sync/SyncManager';
import { getLyrics } from '../2025XMasTour/lyrics/lyricsMap';
import type { TimedLyric } from '../2025XMasTour/lyrics/LyricsManager';
import { ROOMS, ROOM_NAMES, ROOM_FILES, LOCAL_STORAGE_KEYS, TIMINGS, COMMANDS } from './config/constants';
import { copyToClipboard as copyClipboardUtil, isValidSyncCode } from './config/utils';
import { ONIGHT_DIVINE_SCRIPTS } from './onightdivine-script';
import {
  subscribeNarrators,
  saveNarratorsCloud,
  sendRemoteCommandCloud,
  saveGlowPosCloud,
  saveCurrentSceneCloud,
  subscribeCurrentScene,
  subscribeAnimalsLayout,
  saveAnimalLayoutCloud,
  subscribeGlobalBlackout,
  saveGlobalBlackoutCloud,
  generateEasySyncCode,
  subscribeScreens,
  subscribeBlackoutMap,
  setScreenBlackoutCloud,
  setAllScreensBlackoutCloud,
  renameScreenCloud,
  removeScreenCloud,
  type AnimalLayout,
  type ScreenInfo,
} from './onightdivine-sync';

interface ControlState {
  isConnected: boolean;
  currentCode: string;
  syncManager: SyncManager | null;
  lyricsCache: Record<string, TimedLyric[]>; // Cache loaded lyrics
  activeRoomId: string | null;
}

const state: ControlState = {
  isConnected: false,
  currentCode: '',
  syncManager: null,
  lyricsCache: {},
  activeRoomId: null,
};

const ROOM_ORDER = [ROOMS.EMMANUEL, ROOMS.TWILIGHT, ROOMS.FAITHFUL, ROOMS.JOY, ROOMS.SILENT];
const addedRooms = new Set<string>();

const ROOM_SCRIPTS: Record<string, { lines: { speaker: string; text: string }[]; cue: string }> = {
  'room-emmanuel': {
    lines: [
      {
        speaker: 'Angel (Narrator)',
        text:
          "Before shepherds watched, before Mary believed, before a baby's cry filled Bethlehem, God made a promise. His people waited for hope to come, not in power or armies, but in love. The prophets spoke of a Messiah who would bring light to the darkness.",
      },
      {
        speaker: 'Isaiah',
        text:
          'Read Isaiah 9:6-7<br/>For unto us a Child is born, unto us a Son is given; And the government will be upon His shoulder. And His name will be called Wonderful, Counselor, Mighty God, Everlasting Father, Prince of Peace.',
      },
      {
        speaker: 'Angel (Narrator)',
        text:
          "From the very beginning, God's plan was redemption. And heaven waited for the day when His Word would become flesh.",
      },
    ],
    cue: 'Cue Singing (O Come Emmanuel)',
  },
  'room-twilight': {
    lines: [
      {
        speaker: 'Angel (Narrator)',
        text:
          'When the time was right, God sent one of us to deliver the message. Gabriel was sent to a young woman named Mary, chosen by grace to bear the Savior.',
      },
      {
        speaker: 'Gabriel',
        text:
          "Luke 1:30-33 (NKJV)<br/>Then the angel said to her, 'Do not be afraid, Mary, for you have found favor with God. And behold, you will conceive in your womb and bring forth a Son, and shall call His name Jesus. He will be great, and will be called the Son of the Highest; and the Lord God will give Him the throne of His father David. And He will reign over the house of Jacob forever, and of His kingdom there will be no end.'",
      },
      {
        speaker: 'Mary',
        text:
          "Luke 1:38 (NKJV)<br/>Then Mary said, 'Behold the maidservant of the Lord! Let it be to me according to your word.' And the angel departed from her.",
      },
      {
        speaker: 'Angel',
        text: 'And Heaven rejoiced. The King was coming to dwell among His people.',
      },
    ],
    cue: 'Sing – Hark the Herald Angels Sing',
  },
  'room-faithful': {
    lines: [
      {
        speaker: 'Angel (Narrator)',
        text:
          'Mary and Joseph obeyed the decree to travel to Bethlehem. Though weary and poor, they followed faithfully, trusting God\'s hand to guide them.',
      },
      {
        speaker: 'Mary',
        text:
          'Luke 2:4-5 (NKJV)<br/>Joseph also went up from Galilee, out of the city of Nazareth, into Judea, to the city of David, which is called Bethlehem, because he was of the house and lineage of David, to be registered with Mary, his betrothed wife, who was with child.',
      },
      {
        speaker: 'Angel (Narrator)',
        text: 'Every step fulfilled prophecy. Every hardship was part of the plan. In the silence of the night, Heaven drew near.',
      },
    ],
    cue: 'Sing – O Come All Ye Faithful',
  },
  'room-joy': {
    lines: [
      {
        speaker: 'Angel (Narrator)',
        text:
          'And then it happened. The night sky opened. The glory of God shone bright, and we filled the heavens with praise.',
      },
      {
        speaker: 'Shepherds',
        text:
          "Luke 2:9-11 (NKJV)<br/>And behold, an angel of the Lord stood before them, and the glory of the Lord shone around them, and they were greatly afraid. Then the angel said to them, 'Do not be afraid, for behold, I bring you good tidings of great joy which will be to all people. For there is born to you this day in the city of David a Savior, who is Christ the Lord.'",
      },
      {
        speaker: 'Angels (all)',
        text:
          "Luke 2:14 (NKJV)<br/>'Glory to God in the highest, And on earth peace, goodwill toward men!'",
      },
      {
        speaker: 'Angel (Narrator)',
        text:
          "The good news was not announced to kings or nobles, but to shepherds. God's message of peace came first to the humble.",
      },
    ],
    cue: 'Sing – Joy to the World',
  },
  'room-silent': {
    lines: [
      {
        speaker: 'Angel (Narrator)',
        text:
          'The long انتظار (en-tuh-ZAR, meaning waiting / expectation) was over. In the stillness of Bethlehem, God\'s promise was about to be seen with human eyes.',
      },
      {
        speaker: 'Angel (Narrator)',
        text:
          'There was no room in any inn, so the Savior of the world was born in a stable and laid in a manger.',
      },
      {
        speaker: 'Angel (Narrator)',
        text:
          'Luke 2:6-7 (NKJV)<br/>So it was, that while they were there, the days were completed for her to be delivered. And she brought forth her firstborn Son, and wrapped Him in swaddling cloths, and laid Him in a manger, because there was no room for them in the inn.',
      },
      {
        speaker: 'Angel (Narrator)',
        text:
          'On that holy night, heaven touched earth. The Prince of Peace had come, and God was with us.',
      },
    ],
    cue: 'Sing – Silent Night',
  },
};

// DOM Elements
const menuToggleBtn = document.getElementById('menuToggleBtn')!;
const menuOverlay = document.getElementById('menuOverlay')!;
const menuPanel = document.getElementById('menuPanel')!;

// Set initial ARIA attributes
menuToggleBtn.setAttribute('aria-expanded', 'false');
menuToggleBtn.setAttribute('aria-label', 'Toggle menu');

const codeSetupSection = document.getElementById('codeSetupSection')!;
const playbackSection = document.getElementById('playbackSection')!;
const globalControlsMenu = document.getElementById('globalControlsMenu')!;
const roomLinksMenu = document.getElementById('roomLinksMenu')!;
const disconnectSection = document.getElementById('disconnectSection')!;
const syncCodeInput = document.getElementById('syncCodeInput') as HTMLInputElement;
const connectBtn = document.getElementById('connectBtn')!;
const addCodeBtn = document.getElementById('addCodeBtn')!;
const disconnectBtn = document.getElementById('disconnectBtn')!;
const codesList = document.getElementById('codesList')!;
const codesHint = document.getElementById('codesHint')!;
const roomStatusGrid = document.getElementById('roomStatusGrid')!;
const noRoomsMessage = document.getElementById('noRoomsMessage')!;
const roomControlsContainer = document.getElementById('roomControlsContainer')!;
const roomNav = document.getElementById('roomNav')!;
const globalPlayBtn = document.getElementById('globalPlayBtn')!;
const globalPauseBtn = document.getElementById('globalPauseBtn')!;
const globalStopBtn = document.getElementById('globalStopBtn')!;
const globalResetBtn = document.getElementById('globalResetBtn')!;
const roomLinksList = document.getElementById('roomLinksList')!;
const copyAllLinksBtn = document.getElementById('copyAllLinksBtn')!;

// Load saved codes on page load
function loadSavedCodes(): void {
  try {
    const codesJson = localStorage.getItem(LOCAL_STORAGE_KEYS.SYNC_CODES);
    const codes = codesJson ? JSON.parse(codesJson) : [];

    if (codes.length === 0) {
      codesHint.style.display = 'block';
      return;
    }

    codesHint.style.display = 'none';
    codesList.innerHTML = codes
      .map(
        (code: string) => `
      <div class="code-item" data-code="${escapeHtml(code)}">
        <span class="code-text">${escapeHtml(code)}</span>
        <button class="btn btn-small btn-outline code-connect-btn">Connect</button>
        <button class="btn btn-small btn-outline btn-danger code-remove-btn">Remove</button>
      </div>
    `
      )
      .join('');

    // Add event listeners to buttons using event delegation
    codesList.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const item = target.closest('.code-item');
      if (!item) return;

      const code = item.getAttribute('data-code');
      if (!code) return;

      if (target.classList.contains('code-connect-btn')) {
        connectToCode(code);
      } else if (target.classList.contains('code-remove-btn')) {
        removeCode(code);
      }
    });
  } catch (err) {
    console.error('Failed to load saved codes:', err);
  }
}

function renderScript(roomId: string): string {
  const script = ROOM_SCRIPTS[roomId];
  if (!script) return '';

  const lines = script.lines
    .map(
      (line) => `
        <div class="room-script__line">
          <span class="room-script__speaker">${escapeHtml(line.speaker)}:</span>
          <span class="room-script__text">${line.text}</span>
        </div>
      `
    )
    .join('');

  return `
    <div class="room-script">
      <div class="room-script__header">Script</div>
      <div class="room-script__body">${lines}</div>
      <div class="room-script__cue">${escapeHtml(script.cue)}</div>
    </div>
  `;
}

// Render room navigation and wire up selection
function renderRoomNav(roomIds: string[]): void {
  if (!roomNav) return;

  if (roomIds.length === 0) {
    roomNav.innerHTML = '';
    state.activeRoomId = null;
    updateActiveRoomVisibility();
    return;
  }

  if (!state.activeRoomId || !roomIds.includes(state.activeRoomId)) {
    state.activeRoomId = roomIds[0] || null;
  }

  roomNav.innerHTML = roomIds
    .map(
      (roomId) => `
        <button
          class="room-nav__btn${roomId === state.activeRoomId ? ' room-nav__btn--active' : ''}"
          data-room-id="${roomId}"
          aria-pressed="${roomId === state.activeRoomId}"
          type="button"
        >
          ${escapeHtml(ROOM_NAMES[roomId] || roomId)}
        </button>
      `
    )
    .join('');

  const buttons = roomNav.querySelectorAll('.room-nav__btn');
  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const roomId = btn.getAttribute('data-room-id');
      if (roomId) {
        setActiveRoom(roomId);
      }
    });
  });

  updateActiveRoomVisibility();
}

function setActiveRoom(roomId: string): void {
  if (!roomId) return;
  state.activeRoomId = roomId;
  updateNavActiveState();
  updateActiveRoomVisibility();
}

function updateNavActiveState(): void {
  if (!roomNav) return;
  const buttons = roomNav.querySelectorAll('.room-nav__btn');
  buttons.forEach((btn) => {
    const btnRoomId = btn.getAttribute('data-room-id');
    const isActive = btnRoomId === state.activeRoomId;
    btn.classList.toggle('room-nav__btn--active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });
}

function updateActiveRoomVisibility(): void {
  const controls = roomControlsContainer.querySelectorAll('.room-control');
  controls.forEach((control) => {
    const roomId = control.getAttribute('data-room-id');
    const isActive = roomId === state.activeRoomId;
    control.classList.toggle('room-control--hidden', !isActive);
  });
}

// Connect to a code
function connectToCode(code: string): void {
  syncCodeInput.value = code;
  connect();
}

// Remove a code
function removeCode(code: string): void {
  if (confirm(`Remove code "${code}"?`)) {
    try {
      const codesJson = localStorage.getItem(LOCAL_STORAGE_KEYS.SYNC_CODES);
      let codes = codesJson ? JSON.parse(codesJson) : [];
      codes = codes.filter((c: string) => c !== code);
      localStorage.setItem(LOCAL_STORAGE_KEYS.SYNC_CODES, JSON.stringify(codes));
      loadSavedCodes();
    } catch (err) {
      console.error('Failed to remove code:', err);
      alert('Failed to remove code');
    }
  }
}

// Connect to sync system
async function connect(): Promise<void> {
  const code = syncCodeInput.value.trim().toUpperCase();

  if (!code) {
    alert('Please enter a sync code');
    return;
  }

  if (!isValidSyncCode(code)) {
    alert('Invalid sync code: must be 3-20 characters, letters/numbers/hyphens only');
    return;
  }

  try {
    // Create sync manager for control panel
    const syncManager = new SyncManager(code, 'control-panel');
    await syncManager.initControl();

    state.syncManager = syncManager;
    state.isConnected = true;
    state.currentCode = code;

    // Update UI
    updateConnectionUI();

    // Fetch all initial room statuses on connect (will be empty if rooms haven't sent status yet)
    // Rooms will send status on page load, so this catches any that are already connected
    syncManager.getAllRoomStatuses().then(statuses => {
      Object.values(statuses).forEach(status => {
        updateRoomStatusFromListener(status);
      });
    });

    // Listen for real-time status updates from rooms (push instead of poll)
    // This catches new rooms as they connect and send their initial status
    syncManager.onStatus((status) => {
      updateRoomStatusFromListener(status);
    });

    renderRoomLinks();
  } catch (err) {
    alert(`Failed to connect: ${err instanceof Error ? err.message : 'Unknown error'}`);
  }
}

// Disconnect
function disconnect(): void {
  if (state.syncManager) {
    state.syncManager.destroy();
  }

  state.isConnected = false;
  state.currentCode = '';
  state.syncManager = null;

  updateConnectionUI();
  renderRoomLinks();
}

function getActivePlay(): 'ONightDivine' | '2025XMasTour' {
  const params = new URLSearchParams(window.location.search);
  const rawPlay = (params.get('play') || 'ONightDivine').trim().toLowerCase();
  return rawPlay === '2025xmastour' || rawPlay === '2025' ? '2025XMasTour' : 'ONightDivine';
}

const DEFAULT_ANIMAL_LAYOUTS: Record<string, AnimalLayout> = {
  donkey: { x: 10, y: 81, size: 35 },
  sheep: { x: 18, y: 98, size: 18 },
  ox: { x: 84, y: 96, size: 35 },
  camel: { x: 100, y: 65, size: 35 },
};
let selectedAnimal = 'donkey';
const animalLayouts: Record<string, AnimalLayout> = {
  donkey: { ...DEFAULT_ANIMAL_LAYOUTS.donkey },
  sheep: { ...DEFAULT_ANIMAL_LAYOUTS.sheep },
  ox: { ...DEFAULT_ANIMAL_LAYOUTS.ox },
  camel: { ...DEFAULT_ANIMAL_LAYOUTS.camel },
};

function updateAnimalPadUI(): void {
  const layout = animalLayouts[selectedAnimal] || DEFAULT_ANIMAL_LAYOUTS.donkey;
  const pad = document.getElementById('animalPositionPad');
  const readout = document.getElementById('animalPositionReadout');
  const slider = document.getElementById('animalSizeSlider') as HTMLInputElement | null;
  const sizeVal = document.getElementById('animalSizeVal');
  if (pad) {
    pad.style.setProperty('--pad-x', `${layout.x}%`);
    pad.style.setProperty('--pad-y', `${layout.y}%`);
  }
  if (readout) {
    readout.textContent = `${layout.x}% × ${layout.y}% · ${layout.size}vw`;
  }
  if (slider) {
    slider.value = String(layout.size);
  }
  if (sizeVal) {
    sizeVal.textContent = `${layout.size}%`;
  }
  document.querySelectorAll<HTMLButtonElement>('[data-select-animal]').forEach((btn) => {
    const isSel = btn.getAttribute('data-select-animal') === selectedAnimal;
    btn.classList.toggle('btn-primary', isSel);
    btn.classList.toggle('btn-secondary', !isSel);
  });
}

let unsubNarrators: (() => void) | null = null;
let unsubAnimals: (() => void) | null = null;
let unsubCurrentScene: (() => void) | null = null;
let unsubScreens: (() => void) | null = null;
let unsubBlackout: (() => void) | null = null;
let unsubGlobalBlackout: (() => void) | null = null;

const BLACKOUT_STORAGE_KEY = 'onightdivine_blackout_v1';
let isBlackoutActive = false;
try {
  isBlackoutActive = localStorage.getItem(BLACKOUT_STORAGE_KEY) === '1';
} catch {
  isBlackoutActive = false;
}

function updateBlackoutButtonUI(active: boolean): void {
  const btn = document.getElementById('onightBlackoutBtn');
  if (!btn) return;
  btn.classList.toggle('is-blackout-active', active);
  btn.innerHTML = active
    ? 'Unfade Screen<br><small>(Currently Black)</small>'
    : 'Fade to Black<br><small>(B / F)</small>';
}

let remoteBroadcastChannel: BroadcastChannel | null = null;
const connectedScreens: Record<string, ScreenInfo> = {};
const screenBlackoutMap: Record<string, boolean> = {};

function updatePreviewBlackoutBadge(): void {
  const badge = document.getElementById('livePreviewBlackoutBadge');
  if (!badge) return;
  const anyBlackedOut = isBlackoutActive || Object.values(screenBlackoutMap).some(Boolean);
  badge.style.display = anyBlackedOut ? 'inline-block' : 'none';
}

function updateLiveScreenPreview(page: string): void {
  const iframe = document.getElementById('liveScreenPreviewFrame') as HTMLIFrameElement | null;
  if (!iframe || !page) return;
  const qs = new URLSearchParams();
  qs.set('preview', '1');
  if (state.currentCode) {
    qs.set('sync-code', state.currentCode);
  }
  const nextSrc = `../ONightDivine/${page}?${qs.toString()}`;
  if (iframe.getAttribute('data-preview-src') !== nextSrc) {
    iframe.setAttribute('data-preview-src', nextSrc);
    iframe.src = nextSrc;
  }
  updatePreviewBlackoutBadge();
}

function renderConnectedScreens(): void {
  const listEl = document.getElementById('connectedScreensList');
  if (!listEl) return;
  updatePreviewBlackoutBadge();

  const screens = Object.values(connectedScreens).sort((a, b) => {
    if (a.online !== b.online) return a.online ? -1 : 1;
    return (a.name || a.id).localeCompare(b.name || b.id);
  });

  if (screens.length === 0) {
    listEl.innerHTML =
      '<p class="form-hint">No stage screens connected yet. Open a stage screen with this Sync Code (or add <code>&amp;screen=Name</code> to name it).</p>';
    return;
  }

  listEl.innerHTML = screens
    .map((scr) => {
      const isBlackedOut = Boolean(screenBlackoutMap[scr.id]);
      const cleanTitle = (scr.title || scr.page || '').replace(/\s*—\s*O Night Divine$/i, '');
      const rowClasses = [
        'screen-row',
        isBlackedOut ? 'screen-row--blackout' : '',
        !scr.online ? 'screen-row--offline' : '',
      ]
        .filter(Boolean)
        .join(' ');
      return `
        <div class="${rowClasses}" data-screen-id="${escapeHtml(scr.id)}">
          <div class="screen-row__meta">
            <span class="screen-row__dot${scr.online ? ' screen-row__dot--online' : ''}" title="${scr.online ? 'Online' : 'Offline'}"></span>
            <div class="screen-row__info">
              <span class="screen-row__name">${escapeHtml(scr.name || scr.id)}</span>
              <span class="screen-row__page">${escapeHtml(cleanTitle)}${!scr.online ? ' (offline)' : ''}</span>
            </div>
          </div>
          <div class="screen-row__actions">
            <button type="button" class="btn btn-small ${isBlackedOut ? 'btn-danger' : 'btn-secondary'}" data-toggle-screen-blackout="${escapeHtml(scr.id)}">
              ${isBlackedOut ? 'Blacked Out' : 'Blackout'}
            </button>
            <button type="button" class="btn btn-small btn-outline" data-rename-screen="${escapeHtml(scr.id)}" title="Rename screen">✎</button>
            <button type="button" class="btn btn-small btn-outline" data-remove-screen="${escapeHtml(scr.id)}" title="Remove screen">✕</button>
          </div>
        </div>
      `;
    })
    .join('');
}

function setSingleScreenBlackout(screenId: string, blackedOut: boolean): void {
  screenBlackoutMap[screenId] = blackedOut;
  renderConnectedScreens();
  if (remoteBroadcastChannel) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    remoteBroadcastChannel.postMessage({
      id,
      action: 'set-blackout',
      targetScreenId: screenId,
      blackedOut,
    });
  }
  if (state.currentCode) {
    void setScreenBlackoutCloud(state.currentCode, screenId, blackedOut);
  }
}

function setAllScreensBlackout(blackedOut: boolean): void {
  const ids = Object.keys(connectedScreens);
  ids.forEach((id) => {
    screenBlackoutMap[id] = blackedOut;
  });
  renderConnectedScreens();
  if (remoteBroadcastChannel) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    remoteBroadcastChannel.postMessage({
      id,
      action: 'set-blackout',
      targetScreenId: 'all',
      blackedOut,
    });
  }
  if (state.currentCode && ids.length) {
    void setAllScreensBlackoutCloud(state.currentCode, ids, blackedOut);
  }
}

// Update UI based on connection state
function updateConnectionUI(): void {
  const activePlay = getActivePlay();
  const onightSection = document.getElementById('onightDivineAdminSection');
  const syncBanner = document.getElementById('syncRequiredBanner');

  if (state.isConnected) {
    try {
      localStorage.setItem('onightdivine_last_sync_code', state.currentCode);
    } catch {
      // Ignore storage errors
    }
    codeSetupSection.style.display = 'none';
    if (syncBanner) syncBanner.style.display = 'none';
    if (activePlay === 'ONightDivine') {
      playbackSection.style.display = 'none';
      if (onightSection) onightSection.style.display = 'block';
      globalControlsMenu.style.display = 'none';
    } else {
      playbackSection.style.display = 'block';
      if (onightSection) onightSection.style.display = 'none';
      globalControlsMenu.style.display = 'block';
    }
    roomLinksMenu.style.display = 'block';
    disconnectSection.style.display = 'block';
    updateONightLinksWithCode();
    syncONightNarratorsSubscription();
    updateLiveScreenPreview(currentONightPage);
    renderRoomLinks();
  } else {
    codeSetupSection.style.display = 'block';
    if (syncBanner) syncBanner.style.display = 'block';
    playbackSection.style.display = 'none';
    if (onightSection) onightSection.style.display = 'none';
    globalControlsMenu.style.display = 'none';
    roomLinksMenu.style.display = 'none';
    disconnectSection.style.display = 'none';
    if (unsubNarrators) {
      unsubNarrators();
      unsubNarrators = null;
    }
    if (unsubAnimals) {
      unsubAnimals();
      unsubAnimals = null;
    }
    if (unsubCurrentScene) {
      unsubCurrentScene();
      unsubCurrentScene = null;
    }
    if (unsubScreens) {
      unsubScreens();
      unsubScreens = null;
    }
    if (unsubBlackout) {
      unsubBlackout();
      unsubBlackout = null;
    }
    if (unsubGlobalBlackout) {
      unsubGlobalBlackout();
      unsubGlobalBlackout = null;
    }
    Object.keys(connectedScreens).forEach((k) => delete connectedScreens[k]);
    Object.keys(screenBlackoutMap).forEach((k) => delete screenBlackoutMap[k]);
    renderConnectedScreens();
    loadSavedCodes();
    renderRoomLinks();
  }
}

// Render room URLs for sharing
function renderRoomLinks(): void {
  if (!roomLinksList) return;

  if (!state.currentCode) {
    roomLinksList.innerHTML = '<p class="form-hint">Enter and connect with a sync code to generate room URLs.</p>';
    return;
  }

  // Determine base path from current location
  // If control.html is at /path/to/control.html, extract /path/to/
  const currentPath = window.location.pathname;
  const pathParts = currentPath.split('/').filter(p => p); // Remove empty parts
  pathParts.pop(); // Remove the filename (control.html or control)
  if (pathParts[pathParts.length - 1] === 'shared') {
    pathParts.pop();
  }
  const basePath = pathParts.length > 0 ? '/' + pathParts.join('/') + '/' : '/';

  const origin = window.location.origin.replace(/\/$/, '');
  const activePlay = getActivePlay();
  const linkEntries: Array<[string, string]> =
    activePlay === 'ONightDivine'
      ? [
          ['Stage Screen (Starts at Intro)', 'ONightDivine/intro.html'],
          ['Title Screen', 'ONightDivine/title.html'],
          ['Live Script Reader', 'ONightDivine/script.html'],
          ['Hub & Checklist', 'ONightDivine/index.html'],
        ]
      : ROOM_ORDER.map((roomId) => [ROOM_NAMES[roomId] || roomId, ROOM_FILES[roomId]] as [string, string]).filter(
          ([, fileName]) => Boolean(fileName)
        );

  const items = linkEntries
    .map(([label, fileName]) => {
      const url = `${origin}${basePath}${fileName}?sync-code=${encodeURIComponent(state.currentCode)}`;
      return `
        <div class="room-link-item">
          <div class="room-link-meta">
            <strong>${escapeHtml(label)}</strong>
            <a href="${url}" target="_blank" class="room-link-url">${escapeHtml(url)}</a>
          </div>
          <div class="room-link-actions">
            <button class="btn btn-small btn-outline" data-copy-url="${escapeHtml(url)}" title="Copy to clipboard">Copy</button>
            <button class="btn btn-small btn-outline" data-share-messenger="${escapeHtml(url)}" title="Share via Facebook Messenger">Share</button>
          </div>
        </div>
      `;
    })
    .join('');

  roomLinksList.innerHTML = items;
}

// Update room status from real-time Firebase listener (called when rooms push updates)
function updateRoomStatusFromListener(roomStatus: RoomState): void {
  const roomControl = roomControlsContainer.querySelector(`[data-room-id="${roomStatus.roomId}"]`) as HTMLElement;

  if (!roomControl) {
    // Room not yet in UI, fetch all statuses to build initial list
    if (state.syncManager) {
      state.syncManager.getAllRoomStatuses().then(statuses => {
        updateRoomStatus(statuses);
      });
    }
    return;
  }

  // Update border color: green = playing, yellow = paused/inactive, red = stopped
  let borderColor = 'yellow'; // default: paused or inactive
  if (roomStatus.isPlaying) {
    borderColor = 'green'; // playing
  } else if (roomStatus.currentTime === 0 && !roomStatus.isPlaying) {
    borderColor = 'red'; // stopped/reset
  }

  const wasExpanded = roomControl.classList.contains('room-control--expanded');
  const wasHidden = roomControl.classList.contains('room-control--hidden');
  roomControl.className = `room-control room-control--${borderColor}${wasExpanded ? ' room-control--expanded' : ''}${wasHidden ? ' room-control--hidden' : ''}`;
  roomControl.setAttribute('data-lyrics-open', String(wasExpanded));

  // Update play indicator (hide when stopped)
  const playIndicator = roomControl.querySelector('.play-indicator') as HTMLElement;
  if (playIndicator) {
    playIndicator.style.display = roomStatus.isPlaying ? 'block' : 'none';
  }

  // Update status badge
  const statusBadge = roomControl.querySelector('.status-badge') as HTMLElement;
  if (statusBadge) {
    let badgeClass = 'inactive';
    let badgeText = 'Disconnected';
    if (roomStatus.isActive) {
      if (roomStatus.isPlaying) {
        badgeClass = 'active';
        badgeText = 'Playing';
      } else if (roomStatus.currentTime === 0) {
        badgeClass = 'stopped';
        badgeText = 'Stopped';
      } else {
        badgeClass = 'paused';
        badgeText = 'Paused';
      }
    }
    statusBadge.className = `status-badge status-badge--${badgeClass}`;
    statusBadge.textContent = badgeText;
  }

  // Update time display data attributes
  const timeDisplay = roomControl.querySelector('.time-display') as HTMLElement;
  if (timeDisplay) {
    // Only update playback data if we have fresh timing info
    if (roomStatus.playStartTime && roomStatus.playStartTime > 0) {
      timeDisplay.setAttribute('data-playing', String(roomStatus.isPlaying));
      timeDisplay.setAttribute('data-start-time', String(roomStatus.playStartTime));
      timeDisplay.setAttribute('data-start-pos', String(roomStatus.playStartPosition || 0));
    } else {
      timeDisplay.setAttribute('data-playing', String(roomStatus.isPlaying));
    }
  }

  // Persist song/time metadata for toggling (fallback to existing song if status omitted it)
  const effectiveElapsed =
    roomStatus.isPlaying && roomStatus.playStartTime !== undefined && roomStatus.playStartPosition !== undefined
      ? (Date.now() - roomStatus.playStartTime) / 1000 + roomStatus.playStartPosition
      : roomStatus.currentTime;

  const existingSongId = roomControl.getAttribute('data-song-id') || '';
  const nextSongId = roomStatus.songId || existingSongId;
  roomControl.setAttribute('data-song-id', nextSongId);
  roomControl.setAttribute('data-last-time', String(effectiveElapsed || 0));
  roomControl.setAttribute('data-last-playing', String(roomStatus.isPlaying));

  // Choose song for lyrics (persist across heartbeats with no songId)
  const songForLyrics = roomStatus.songId || nextSongId || undefined;

  // Update lyrics toggle button text/state
  const toggleBtn = roomControl.querySelector('.toggle-lyrics-btn') as HTMLButtonElement | null;
  if (toggleBtn) {
    const hasSong = Boolean(songForLyrics);
    toggleBtn.disabled = !hasSong;
    const isOpen = roomControl.getAttribute('data-lyrics-open') === 'true';
    toggleBtn.textContent = hasSong ? (isOpen ? 'Hide Lyrics' : 'Show Lyrics') : 'Show Lyrics';
  }

  // Update lyrics display based on play state, using timestamp-based time when available
  let effectiveCurrentTime = roomStatus.currentTime;
  if (
    roomStatus.isPlaying &&
    roomStatus.playStartTime !== undefined &&
    roomStatus.playStartPosition !== undefined
  ) {
    const elapsed = (Date.now() - roomStatus.playStartTime) / 1000;
    effectiveCurrentTime = roomStatus.playStartPosition + elapsed;
  }

  updateRoomLyricsDisplay(
    roomStatus.roomId,
    songForLyrics,
    roomStatus.isPlaying,
    effectiveCurrentTime
  );

  // Re-apply the selected tab visibility after live updates.
  updateNavActiveState();
  updateActiveRoomVisibility();
}

// Poll for room status updates (only on initial connect to load rooms)
function startStatusPolling(): void {
  if (!state.isConnected || !state.syncManager) return;

  // Single fetch to populate the initial room list
  state.syncManager.getAllRoomStatuses().then(statuses => {
    updateRoomStatus(statuses);
  });
}

// Update room status display (only updates status, not controls structure)
function updateRoomStatus(roomStatuses: Record<string, RoomState>): void {
  const activeRooms = Object.values(roomStatuses);
  activeRooms.forEach(room => addedRooms.add(room.roomId));

  const sortedRooms = ROOM_ORDER
    .filter(roomId => addedRooms.has(roomId))
    .map(roomId => {
      return roomStatuses[roomId] || {
        roomId,
        isActive: false,
        isPlaying: false,
        currentTime: 0,
        isActivated: false,
        lastUpdate: 0
      };
    });

  if (sortedRooms.length === 0) {
    noRoomsMessage.style.display = 'block';
    roomControlsContainer.innerHTML = '';
    roomNav.innerHTML = '';
    state.activeRoomId = null;
    return;
  }

  noRoomsMessage.style.display = 'none';
  renderRoomNav(sortedRooms.map(room => room.roomId));

  // Preserve existing per-room UI state (lyrics toggle)
  const existingState: Record<string, { open: boolean }> = {};
  roomControlsContainer.querySelectorAll('.room-control').forEach((el) => {
    const roomId = el.getAttribute('data-room-id') || '';
    if (roomId) {
      existingState[roomId] = {
        open: el.classList.contains('room-control--expanded'),
      };
    }
  });

  // Rebuild if number of rooms changed (new room added) or container is empty
  const currentRoomCount = roomControlsContainer.children.length;
  if (currentRoomCount === 0 || currentRoomCount !== sortedRooms.length) {
    roomControlsContainer.innerHTML = sortedRooms
      .map(
        (room) => {
          // Determine border color: green = playing, yellow = paused, red = stopped
          let borderColor = 'yellow';
          if (room.isActive && room.isPlaying) {
            borderColor = 'green';
          } else if (room.isActive && room.currentTime === 0 && !room.isPlaying) {
            borderColor = 'red';
          } else if (!room.isActive) {
            borderColor = 'gray'; // offline
          }

          // Calculate current time locally if playing (reduces Firebase reads)
          let currentTime = room.currentTime;
          if (room.isActive && room.isPlaying && room.playStartTime && room.playStartPosition !== undefined) {
            const elapsed = (Date.now() - room.playStartTime) / 1000;
            currentTime = room.playStartPosition + elapsed;
          }

          const wasOpen = existingState[room.roomId]?.open || false;
          const expandedClass = wasOpen ? ' room-control--expanded' : '';
          const isActiveRoom = room.roomId === state.activeRoomId;
          const hiddenClass = isActiveRoom ? '' : ' room-control--hidden';
          const toggleLabel = wasOpen ? 'Hide Lyrics' : 'Show Lyrics';
          const scriptHtml = renderScript(room.roomId);

          return `
    <div class="room-control room-control--${borderColor}${expandedClass}${hiddenClass}" data-room-id="${room.roomId}" data-song-id="${room.songId || ''}" data-lyrics-open="${wasOpen}">
      <span class="play-indicator" style="display: ${room.isActive && room.isPlaying ? 'block' : 'none'}">▶</span>
      <div class="room-control-header">
        <div class="room-control-title">
          <h4>${escapeHtml(ROOM_NAMES[room.roomId] || room.roomId)}</h4>
          <button class="btn btn-small btn-danger" onclick="removeRoom('${room.roomId}')" title="Remove from list">✕</button>
        </div>
        <div class="room-status-inline">
          <span class="status-badge status-badge--${room.isActive ? 'active' : 'inactive'}">
            ${room.isActive ? 'Connected' : 'Disconnected'}
          </span>
          ${!room.isActive ? '<span class="status-info" style="color: #ff9800;">Refresh room page to reconnect</span>' : ''}
          <span class="status-info time-display" data-playing="${room.isPlaying}" data-start-time="${room.playStartTime || 0}" data-start-pos="${room.playStartPosition || 0}">Time: ${formatTime(currentTime)}</span>
          ${room.isActivated ? '<span class="status-info">✓ Activated</span>' : ''}
        </div>
        <button class="btn btn-small btn-outline toggle-lyrics-btn" onclick="toggleLyrics('${room.roomId}')">${toggleLabel}</button>
      </div>
      <div class="room-buttons">
        <button class="btn btn-small btn-success" onclick="sendCommand('play', '${room.roomId}')">Play</button>
        <button class="btn btn-small btn-warning" onclick="sendCommand('pause', '${room.roomId}')">Pause</button>
        <button class="btn btn-small btn-danger" onclick="sendCommand('stop', '${room.roomId}')">Stop</button>
        <button class="btn btn-small btn-info" onclick="sendCommand('activate', '${room.roomId}')">Activate</button>
        <button class="btn btn-small btn-outline" onclick="sendCommand('reset', '${room.roomId}')">Reset</button>
      </div>
      ${scriptHtml}
      <div class="room-lyrics-display">
        <div class="lyrics-content"></div>
      </div>
    </div>
  `;
        }
      )
      .join('');

    updateActiveRoomVisibility();
  } else {
    // Update only the status attributes and border colors without rebuilding
    sortedRooms.forEach((room) => {
      const roomControl = roomControlsContainer.querySelector(`[data-room-id="${room.roomId}"]`) as HTMLElement;
      if (roomControl) {
        // Update border color: green = playing, yellow = paused, red = stopped
        let borderColor = 'yellow';
        if (room.isPlaying) {
          borderColor = 'green';
        } else if (room.currentTime === 0 && !room.isPlaying) {
          borderColor = 'red';
        }
        const wasExpanded = roomControl.classList.contains('room-control--expanded');
        const wasHidden = roomControl.classList.contains('room-control--hidden');
        const expandedClass = wasExpanded ? ' room-control--expanded' : '';
        const hiddenClass = wasHidden ? ' room-control--hidden' : '';
        roomControl.className = `room-control room-control--${borderColor}${expandedClass}${hiddenClass}`;
        roomControl.setAttribute('data-lyrics-open', String(wasExpanded));
        roomControl.setAttribute('data-song-id', room.songId || '');

        // Update play indicator visibility
        const playIndicator = roomControl.querySelector('.play-indicator') as HTMLElement;
        if (playIndicator) {
          playIndicator.style.display = room.isPlaying ? 'block' : 'none';
        }

        // Update status badge
        const statusBadge = roomControl.querySelector('.status-badge') as HTMLElement;
        if (statusBadge) {
          statusBadge.className = `status-badge status-badge--${room.isActive ? 'active' : 'inactive'}`;
          statusBadge.textContent = room.isActive ? 'Active' : 'Disconnected';
        }

        // Update time display data attributes (local timer will use these)
        const timeDisplay = roomControl.querySelector('.time-display') as HTMLElement;
        if (timeDisplay) {
          // Only update playback data if we have fresh timing info, otherwise preserve existing
          if (room.playStartTime && room.playStartTime > 0) {
            timeDisplay.setAttribute('data-playing', String(room.isPlaying));
            timeDisplay.setAttribute('data-start-time', String(room.playStartTime));
            timeDisplay.setAttribute('data-start-pos', String(room.playStartPosition || 0));
          } else {
            // If no fresh timing data but room says it's playing, keep using existing timer data
            timeDisplay.setAttribute('data-playing', String(room.isPlaying));
          }
        }

        // Update activated status
        const statusInline = roomControl.querySelector('.room-status-inline');
        if (statusInline) {
          // Remove existing activated spans
          const existingActivated = statusInline.querySelector('.status-info:last-child');
          if (existingActivated && existingActivated.textContent?.includes('✓')) {
            existingActivated.remove();
          }

          // Add new one if activated
          if (room.isActivated) {
            const span = document.createElement('span');
            span.className = 'status-info';
            span.textContent = '✓ Activated';
            statusInline.appendChild(span);
          }
        }

        // Update toggle button text/state based on song availability
        const toggleBtn = roomControl.querySelector('.toggle-lyrics-btn') as HTMLButtonElement | null;
        if (toggleBtn) {
          const hasSong = Boolean(room.songId);
          toggleBtn.disabled = !hasSong;
          const isOpen = roomControl.getAttribute('data-lyrics-open') === 'true';
          toggleBtn.textContent = hasSong ? (isOpen ? 'Hide Lyrics' : 'Show Lyrics') : 'Show Lyrics';
        }
      }
    });

    updateNavActiveState();
    updateActiveRoomVisibility();
  }
}

// Send command
function sendCommand(
  command: 'play' | 'pause' | 'seek' | 'activate' | 'stop' | 'reset',
  roomId?: string
): void {
  if (!state.syncManager) return;

  state.syncManager.sendCommand(command, roomId);
  console.log(`Sent command: ${command}${roomId ? ` to ${roomId}` : ' (broadcast)'}`);
}

// Seek to specific time (with timestamp for sync)
function seekToTime(roomId: string, seekTime: number): void {
  if (!state.syncManager) return;

  // Send timestamp so room can account for network delay
  state.syncManager.sendCommand('seek', roomId, {
    time: seekTime,
    commandTimestamp: Date.now()
  });

  console.log(`[Control] Seeking ${roomId} to ${seekTime}s`);
}

// Manually toggle lyrics visibility for a room
function toggleLyrics(roomId: string): void {
  const roomControl = roomControlsContainer.querySelector(`[data-room-id="${roomId}"]`) as HTMLElement;
  if (!roomControl) return;

  const songId = roomControl.getAttribute('data-song-id') || undefined;
  if (!songId) return;

  const currentlyOpen = roomControl.getAttribute('data-lyrics-open') === 'true';
  const nextOpen = !currentlyOpen;
  roomControl.setAttribute('data-lyrics-open', String(nextOpen));

  const lastPlaying = roomControl.getAttribute('data-last-playing') === 'true';
  let lastTime = parseFloat(roomControl.getAttribute('data-last-time') || '0');
  if (!Number.isFinite(lastTime)) {
    const timeDisplay = roomControl.querySelector('.time-display') as HTMLElement | null;
    if (timeDisplay) {
      const isPlaying = timeDisplay.getAttribute('data-playing') === 'true';
      const startTime = Number(timeDisplay.getAttribute('data-start-time'));
      const startPos = Number(timeDisplay.getAttribute('data-start-pos'));
      if (isPlaying && startTime > 0 && startPos >= 0) {
        lastTime = startPos + (Date.now() - startTime) / 1000;
      }
    }
  }

  // Only toggle class here (manual control)
  if (nextOpen) {
    roomControl.classList.add('room-control--expanded');
  } else {
    roomControl.classList.remove('room-control--expanded');
  }

  // Re-render/highlight based on current state
  updateRoomLyricsDisplay(roomId, songId, lastPlaying, lastTime);
}

// Format time
function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

// Update lyrics display for a room when it has a song (manual toggle controls expansion)
async function updateRoomLyricsDisplay(roomId: string, songId: string | undefined, isPlaying: boolean, currentTime: number): Promise<void> {
  const roomControl = roomControlsContainer.querySelector(`[data-room-id="${roomId}"]`) as HTMLElement;
  if (!roomControl) return;

  const lyricsDisplay = roomControl.querySelector('.room-lyrics-display') as HTMLElement;
  const lyricsContent = roomControl.querySelector('.lyrics-content') as HTMLElement;
  if (!lyricsDisplay || !lyricsContent) return;

  const storedSongId = roomControl.getAttribute('data-song-id') || undefined;
  const activeSongId = songId || storedSongId;

  const toggleBtn = roomControl.querySelector('.toggle-lyrics-btn') as HTMLButtonElement | null;
  const isOpen = roomControl.getAttribute('data-lyrics-open') === 'true';

  if (toggleBtn) {
    const hasSong = Boolean(activeSongId);
    toggleBtn.disabled = !hasSong;
    toggleBtn.textContent = hasSong ? (isOpen ? 'Hide Lyrics' : 'Show Lyrics') : 'Show Lyrics';
  }

  if (activeSongId) {
    // Check if this is a different song than what's currently loaded
    const currentSongId = roomControl.getAttribute('data-current-song-id');
    const needsRender = currentSongId !== activeSongId || lyricsContent.children.length === 0;

    // Load lyrics if not cached
    if (!state.lyricsCache[activeSongId]) {
      try {
        const lyrics = await getLyrics(activeSongId);
        if (lyrics) {
          state.lyricsCache[activeSongId] = lyrics;
        }
      } catch (err) {
        console.error(`[Control] Failed to load lyrics for ${activeSongId}:`, err);
        return;
      }
    }

    // Render lyrics
    const lyrics = state.lyricsCache[activeSongId];
    if (lyrics && lyrics.length > 0) {
      // Only render if song changed or lyrics not present
      if (needsRender) {
        roomControl.setAttribute('data-current-song-id', activeSongId);
        lyricsContent.innerHTML = lyrics
          .map((lyric, idx) => {
            const start = typeof lyric.start === 'string' ? parseFloat(lyric.start) : lyric.start;
            const text = lyric.text || lyric.line || '';
            return `<div class="lyrics-line" data-start="${start}" data-index="${idx}">${escapeHtml(text)}</div>`;
          })
          .join('');

        // Add click handlers to seek to that lyric time
        const lyricLines = lyricsContent.querySelectorAll('.lyrics-line') as NodeListOf<HTMLElement>;
        lyricLines.forEach((line) => {
          line.addEventListener('click', () => {
            const seekTime = parseFloat(line.getAttribute('data-start') || '0');
            seekToTime(roomId, seekTime);
          });
        });
      }

      // Only highlight when user toggles open; no auto expand/collapse
      if (isOpen) {
        updateLyricsHighlight(roomId, currentTime);
      }
    }
  } else {
    // If no song info, leave current visibility/state unchanged (no auto hide)
  }
}

// Update which lyric line is highlighted based on current time
function updateLyricsHighlight(roomId: string, currentTime: number): void {
  const roomControl = roomControlsContainer.querySelector(`[data-room-id="${roomId}"]`) as HTMLElement;
  if (!roomControl) return;

  const lines = roomControl.querySelectorAll('.lyrics-line') as NodeListOf<HTMLElement>;
  if (lines.length === 0) return;

  let activeIdx = -1;

  // Find the current lyric line
  for (let i = lines.length - 1; i >= 0; i--) {
    const start = parseFloat(lines[i].getAttribute('data-start') || '0');
    if (currentTime >= start) {
      activeIdx = i;
      break;
    }
  }

  // Update highlighting (no scrolling)
  lines.forEach((line, idx) => {
    if (idx === activeIdx) {
      line.classList.add('lyrics-line--current');
    } else {
      line.classList.remove('lyrics-line--current');
    }
  });
}


// Update local time displays independently (no Firebase, runs every 500ms)
function updateLocalTimers(): void {
  const timeDisplays = document.querySelectorAll('.time-display');
  timeDisplays.forEach((display) => {
    const isPlaying = display.getAttribute('data-playing') === 'true';
    const startTime = Number(display.getAttribute('data-start-time'));
    const startPos = Number(display.getAttribute('data-start-pos'));

    // Only update if actually playing with a valid start time
    if (isPlaying && startTime > 0 && startPos >= 0) {
      const elapsed = (Date.now() - startTime) / 1000;
      const currentTime = startPos + elapsed;
      display.textContent = `Time: ${formatTime(currentTime)}`;

      // Also update lyrics highlight for this room
      const roomControl = display.closest('.room-control');
      if (roomControl) {
        const roomId = roomControl.getAttribute('data-room-id');
        if (roomId) {
          updateLyricsHighlight(roomId, currentTime);
        }
      }
    }
  });
}

// Update local timers every 500ms for smooth display (independent of Firebase updates)
setInterval(updateLocalTimers, TIMINGS.LOCAL_TIMER_UPDATE);

// Escape HTML
function escapeHtml(text: string): string {
  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  };
  return text.replace(/[&<>"']/g, (c) => map[c]);
}

async function copyToClipboard(text: string, button?: HTMLElement): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    // Flash the button green
    if (button) {
      button.style.backgroundColor = '#4CAF50';
      setTimeout(() => {
        button.style.backgroundColor = '';
      }, 400);
    }
  } catch (err) {
    console.error('Clipboard copy failed:', err);
  }
}

// Event listeners
connectBtn.addEventListener('click', connect);
addCodeBtn.addEventListener('click', () => {
  const code = syncCodeInput.value.trim();
  if (!code) {
    alert('Please enter a sync code');
    return;
  }

  try {
    let codes = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEYS.SYNC_CODES) || '[]');
    if (!codes.includes(code.toUpperCase())) {
      codes.push(code.toUpperCase());
      localStorage.setItem(LOCAL_STORAGE_KEYS.SYNC_CODES, JSON.stringify(codes));
      alert('Code added successfully');
      loadSavedCodes();
    } else {
      alert('Code already registered');
    }
  } catch (err) {
    console.error('Failed to add code:', err);
    alert('Failed to add code');
  }
});

disconnectBtn.addEventListener('click', disconnect);

copyAllLinksBtn.addEventListener('click', (e) => {
  if (!state.currentCode) {
    alert('Connect with a sync code first.');
    return;
  }

  // Determine base path from current location
  const currentPath = window.location.pathname;
  const pathParts = currentPath.split('/').filter(p => p);
  pathParts.pop();
  if (pathParts[pathParts.length - 1] === 'shared') {
    pathParts.pop();
  }
  const basePath = pathParts.length > 0 ? '/' + pathParts.join('/') + '/' : '/';

  const origin = window.location.origin.replace(/\/$/, '');
  const urls = Object.values(ROOM_FILES).map(
    (fileName) => `${origin}${basePath}${fileName}?sync-code=${encodeURIComponent(state.currentCode)}`
  );
  copyToClipboard(urls.join('\n'), e.target as HTMLElement);
});

roomLinksList.addEventListener('click', (event) => {
  const target = event.target as HTMLElement;
  const url = target.getAttribute('data-copy-url');
  if (url) {
    copyToClipboard(url, target);
  }

  const messengerUrl = target.getAttribute('data-share-messenger');
  if (messengerUrl) {
    // Open Facebook Messenger with the link in a new tab
    // User can then select who to send it to
    const encodedUrl = encodeURIComponent(messengerUrl);
    window.open(`https://www.messenger.com/?link=${encodedUrl}`, '_blank', 'width=800,height=600');
  }
});

globalPlayBtn.addEventListener('click', () => sendCommand('play'));
globalPauseBtn.addEventListener('click', () => sendCommand('pause'));
globalStopBtn.addEventListener('click', () => sendCommand('stop'));
globalResetBtn.addEventListener('click', () => sendCommand('reset'));

// Menu toggle functionality
function toggleMenu(): void {
  const isOpen = menuPanel.classList.contains('menu-panel--open');
  if (isOpen) {
    menuPanel.classList.remove('menu-panel--open');
    menuOverlay.classList.remove('menu-overlay--open');
    menuToggleBtn.textContent = '☰';
    menuToggleBtn.setAttribute('aria-expanded', 'false');
  } else {
    menuPanel.classList.add('menu-panel--open');
    menuOverlay.classList.add('menu-overlay--open');
    menuToggleBtn.textContent = '✕';
    menuToggleBtn.setAttribute('aria-expanded', 'true');
  }
}

// Remove a room card from view (will return on next status refresh)
function removeRoom(roomId: string): void {
  if (confirm(`Remove ${ROOM_NAMES[roomId] || roomId} from the list?`)) {
    addedRooms.delete(roomId);
    const roomControl = roomControlsContainer.querySelector(`[data-room-id="${roomId}"]`);
    if (roomControl) {
      roomControl.remove();
    }

    const remaining = Array.from(addedRooms);
    renderRoomNav(remaining);
    updateActiveRoomVisibility();
    if (!remaining.length) {
      noRoomsMessage.style.display = 'block';
    }
  }
}

menuToggleBtn.addEventListener('click', toggleMenu);
menuOverlay.addEventListener('click', toggleMenu);

// Expose functions to global scope for inline onclick handlers
(window as any).sendCommand = sendCommand;
(window as any).toggleLyrics = toggleLyrics;
(window as any).seekToTime = seekToTime;
(window as any).removeRoom = removeRoom;
(window as any).setActiveRoom = setActiveRoom;

interface SceneCapabilities {
  page: string;
  title?: string;
  isSong?: boolean;
  hasSteps?: boolean;
  hasAudio?: boolean;
  hasEffect?: boolean;
  hasStar?: boolean;
  hasShift?: boolean;
  hasFade?: boolean;
  hasHud?: boolean;
  hasAnimals?: boolean;
  hasIntroBoxes?: boolean;
  glowX?: number;
  glowY?: number;
}

function updateGlowPadUI(x: number, y: number): void {
  const pad = document.getElementById('glowPositionPad');
  const readout = document.getElementById('glowPositionReadout');
  const cx = Math.max(0, Math.min(100, Math.round(x)));
  const cy = Math.max(0, Math.min(100, Math.round(y)));
  if (pad) {
    pad.style.setProperty('--pad-x', `${cx}%`);
    pad.style.setProperty('--pad-y', `${cy}%`);
  }
  if (readout) {
    readout.textContent = `${cx}% × ${cy}%`;
  }
}

const NARRATOR_STORAGE_KEY = 'onightdivine_narrator_names_v1';
let currentONightPage = 'intro.html';
let currentONightCaps: SceneCapabilities = { page: 'intro.html', title: 'Intro Screen', hasIntroBoxes: true };
let onightCueListRef: Array<{ label: string; href: string; page: string; tag: string; caps: SceneCapabilities }> = [];

function loadNarratorNames(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(NARRATOR_STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveNarratorNames(names: Record<string, string>): void {
  try {
    localStorage.setItem(NARRATOR_STORAGE_KEY, JSON.stringify(names));
  } catch {
    // Ignore storage errors
  }
}

function renderActiveSceneScript(page: string): void {
  const scriptBox = document.getElementById('onightDivineScriptSection');
  const scriptBody = document.getElementById('onightDivineScriptBody');
  const scriptEntries = ONIGHT_DIVINE_SCRIPTS[page];
  if (!scriptBox || !scriptBody) return;

  if (scriptEntries && scriptEntries.length) {
    const names = loadNarratorNames();
    scriptBox.style.display = 'block';
    scriptBody.innerHTML = scriptEntries
      .map((entry) => {
        if (entry.type === 'direction') {
          return `<div class="stage-script-entry stage-script-entry--direction">${escapeHtml(entry.text)}</div>`;
        }
        const key = entry.speaker || '';
        const displaySpeaker = (names[key] && names[key].trim()) || key;
        return `<div class="stage-script-entry"><span class="stage-script-speaker">${escapeHtml(displaySpeaker)}:</span>${escapeHtml(entry.text)}</div>`;
      })
      .join('');
  } else {
    scriptBox.style.display = 'none';
    scriptBody.innerHTML = '';
  }
}

function applySceneCapabilities(caps: SceneCapabilities): void {
  currentONightPage = caps.page;
  currentONightCaps = caps;
  updateLiveScreenPreview(caps.page);
  const heading = document.getElementById('liveStageHeading');
  if (heading) {
    heading.textContent = caps.title
      ? `Live Stage Controls — ${caps.title.replace(/\s*—\s*O Night Divine$/i, '')}`
      : 'Live Stage Controls';
  }

  const visibility: Record<string, boolean> = {
    'prev-page': true,
    'next-page': true,
    'toggle-blackout': true,
    'next-word': Boolean(caps.isSong),
    'next-verse': Boolean(caps.isSong),
    'reset-words': Boolean(caps.isSong),
    'mark-time': Boolean(caps.isSong && caps.hasAudio),
    'mark-word': Boolean(caps.isSong && caps.hasAudio),
    'toggle-effect': Boolean(caps.hasEffect),
    'toggle-star': Boolean(caps.hasStar),
    'toggle-shift': Boolean(caps.hasShift),
    'toggle-fade': Boolean(caps.hasFade),
    'toggle-hud': Boolean(caps.hasHud),
    'toggle-script': Boolean(ONIGHT_DIVINE_SCRIPTS[caps.page]),
    'toggle-animal-donkey': Boolean(caps.hasAnimals),
    'toggle-animal-sheep': Boolean(caps.hasAnimals),
    'toggle-animal-ox': Boolean(caps.hasAnimals),
    'toggle-animal-camel': Boolean(caps.hasAnimals),
  };

  const section = document.getElementById('onightDivineAdminSection');
  if (section) {
    section.querySelectorAll<HTMLButtonElement>('[data-remote-action]').forEach((btn) => {
      const action = btn.getAttribute('data-remote-action') || '';
      const visible = visibility[action] ?? false;
      btn.style.display = visible ? '' : 'none';
    });

    const songControls = document.getElementById('songLyricsControls');
    if (songControls) {
      songControls.style.display = caps.isSong ? 'flex' : 'none';
    }

    const effectsControls = document.getElementById('sceneEffectsControls');
    if (effectsControls) {
      const hasAnyEffect = Boolean(caps.hasEffect || caps.hasStar || caps.hasShift || caps.hasAnimals);
      effectsControls.style.display = hasAnyEffect ? 'flex' : 'none';
    }

    const glowControl = document.getElementById('glowPositionControl');
    if (glowControl) {
      glowControl.style.display = caps.hasEffect ? 'flex' : 'none';
      if (caps.hasEffect) {
        const gx = typeof caps.glowX === 'number' ? caps.glowX : caps.page === 'scene2.html' ? 60 : 50;
        const gy = typeof caps.glowY === 'number' ? caps.glowY : 35;
        updateGlowPadUI(gx, gy);
      }
    }

    const animalControl = document.getElementById('animalPositionControl');
    if (animalControl) {
      animalControl.style.display = caps.hasAnimals ? 'flex' : 'none';
      if (caps.hasAnimals) {
        updateAnimalPadUI();
      }
    }

    const advancedDropdown = document.getElementById('advancedControlsDropdown');
    if (advancedDropdown) {
      const hasAnyAdvanced = Boolean(caps.hasHud || (caps.isSong && caps.hasAudio));
      advancedDropdown.style.display = hasAnyAdvanced ? 'block' : 'none';
    }

    section.querySelectorAll<HTMLElement>('[data-cue-page]').forEach((btn) => {
      const isCurrent = btn.getAttribute('data-cue-page') === caps.page;
      btn.classList.toggle('btn-primary', isCurrent);
      btn.classList.toggle('btn-secondary', !isCurrent);
    });

    const cueSelect = document.getElementById('onightDivineCueSelect') as HTMLSelectElement | null;
    if (cueSelect && cueSelect.value !== caps.page) {
      cueSelect.value = caps.page;
    }

    renderActiveSceneScript(caps.page);
  }
}

function updateONightLinksWithCode(): void {
  const code = state.currentCode;
  if (!code) return;
  const suffix = `?sync-code=${encodeURIComponent(code)}`;
  document.querySelectorAll<HTMLAnchorElement>('[data-onight-link]').forEach((a) => {
    const file = a.getAttribute('data-onight-link');
    if (file) a.href = `../ONightDivine/${file}${suffix}`;
  });
  document.querySelectorAll<HTMLAnchorElement>('[data-cue-page]').forEach((a) => {
    const page = a.getAttribute('data-cue-page');
    if (page) a.href = `../ONightDivine/${page}${suffix}`;
  });
}

function syncONightNarratorsSubscription(): void {
  if (unsubNarrators) {
    unsubNarrators();
    unsubNarrators = null;
  }
  if (!state.currentCode || getActivePlay() !== 'ONightDivine') return;

  const narratorInputs = document.querySelectorAll<HTMLInputElement>('[data-narrator-key]');
  const applyNarratorInputs = (names: Record<string, string>) => {
    narratorInputs.forEach((input) => {
      const key = input.getAttribute('data-narrator-key') || '';
      const nextVal = names[key] || '';
      if (document.activeElement !== input && input.value !== nextVal) {
        input.value = nextVal;
      }
    });
  };

  unsubNarrators = subscribeNarrators(state.currentCode, (cloudNames) => {
    saveNarratorNames(cloudNames);
    applyNarratorInputs(cloudNames);
    renderActiveSceneScript(currentONightPage);
  });

  if (unsubAnimals) {
    unsubAnimals();
    unsubAnimals = null;
  }
  unsubAnimals = subscribeAnimalsLayout(state.currentCode, (layouts) => {
    Object.entries(layouts).forEach(([key, val]) => {
      if (val && typeof val.x === 'number' && typeof val.y === 'number' && typeof val.size === 'number') {
        animalLayouts[key] = { x: val.x, y: val.y, size: val.size };
      }
    });
    updateAnimalPadUI();
  });

  if (unsubCurrentScene) {
    unsubCurrentScene();
    unsubCurrentScene = null;
  }
  unsubCurrentScene = subscribeCurrentScene(state.currentCode, (sceneState) => {
    if (!sceneState?.page) return;
    const matched = onightCueListRef.find((c) => c.page === sceneState.page);
    if (matched && matched.page !== currentONightPage) {
      applySceneCapabilities(matched.caps);
    }
  });

  if (unsubScreens) {
    unsubScreens();
    unsubScreens = null;
  }
  unsubScreens = subscribeScreens(state.currentCode, (screens) => {
    Object.keys(connectedScreens).forEach((k) => {
      if (!screens[k]) delete connectedScreens[k];
    });
    Object.entries(screens).forEach(([key, scr]) => {
      if (scr && scr.id) {
        connectedScreens[key] = scr;
      }
    });
    renderConnectedScreens();
  });

  if (unsubBlackout) {
    unsubBlackout();
    unsubBlackout = null;
  }
  unsubBlackout = subscribeBlackoutMap(state.currentCode, (map) => {
    Object.keys(screenBlackoutMap).forEach((k) => {
      if (!(k in map)) delete screenBlackoutMap[k];
    });
    Object.entries(map).forEach(([key, val]) => {
      screenBlackoutMap[key] = Boolean(val);
    });
    renderConnectedScreens();
  });

  if (unsubGlobalBlackout) {
    unsubGlobalBlackout();
    unsubGlobalBlackout = null;
  }
  unsubGlobalBlackout = subscribeGlobalBlackout(state.currentCode, (active) => {
    isBlackoutActive = active;
    try {
      localStorage.setItem(BLACKOUT_STORAGE_KEY, active ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
    updateBlackoutButtonUI(active);
    updatePreviewBlackoutBadge();
  });
}

// Initialize Play Mode (?play=ONightDivine or ?play=2025XMasTour)
function initPlayMode(): void {
  const activePlay = getActivePlay();

  const subtitle = document.getElementById('controlSubtitle');
  const cueList = document.getElementById('onightDivineCueList');

  document.querySelectorAll<HTMLAnchorElement>('[data-play-link]').forEach((link) => {
    const isCurrent = link.getAttribute('data-play-link') === activePlay;
    link.classList.toggle('btn-primary', isCurrent);
    link.classList.toggle('btn-secondary', !isCurrent);
  });

  if (activePlay === 'ONightDivine') {
    if (subtitle) subtitle.textContent = 'O Night Divine — Shadow Play Admin & Runner';

    const cues: Array<{ label: string; href: string; page: string; tag: string; caps: SceneCapabilities }> = [
      { label: 'Intro Screen', href: '../ONightDivine/intro.html', page: 'intro.html', tag: 'Intro', caps: { page: 'intro.html', title: 'Intro Screen', hasIntroBoxes: true } },
      { label: 'Title Screen', href: '../ONightDivine/title.html', page: 'title.html', tag: 'Title', caps: { page: 'title.html', title: 'Title Screen' } },
      { label: 'Song 1: Amazing Grace', href: '../ONightDivine/song1-amazing-grace.html', page: 'song1-amazing-grace.html', tag: 'Prelude', caps: { page: 'song1-amazing-grace.html', title: 'Song 1: Amazing Grace', isSong: true, hasAudio: true, hasHud: true } },
      { label: '1. The Annunciation (Mary’s House)', href: '../ONightDivine/scene1.html', page: 'scene1.html', tag: 'Scene 1', caps: { page: 'scene1.html', title: '1. The Annunciation', hasEffect: true, hasHud: true } },
      { label: 'Song 2: O Come, O Come, Emmanuel', href: '../ONightDivine/song2-emmanuel.html', page: 'song2-emmanuel.html', tag: 'Song 2', caps: { page: 'song2-emmanuel.html', title: 'Song 2: O Come, O Come, Emmanuel', isSong: true, hasAudio: true, hasHud: true } },
      { label: '2. Joseph’s Dream', href: '../ONightDivine/scene2.html', page: 'scene2.html', tag: 'Scene 2', caps: { page: 'scene2.html', title: '2. Joseph’s Dream', hasEffect: true, hasShift: true, hasHud: true } },
      { label: '3. Journey & Outside the Inn', href: '../ONightDivine/scene3.html', page: 'scene3.html', tag: 'Scene 3', caps: { page: 'scene3.html', title: '3. Journey & Outside the Inn', hasHud: true } },
      { label: '4. The Birth of Jesus (Stable)', href: '../ONightDivine/scene4.html', page: 'scene4.html', tag: 'Scene 4', caps: { page: 'scene4.html', title: '4. The Birth of Jesus (Stable)', hasHud: true } },
      { label: 'Song 3: Silent Night', href: '../ONightDivine/song4-silent-night.html', page: 'song4-silent-night.html', tag: 'Song 3', caps: { page: 'song4-silent-night.html', title: 'Song 3: Silent Night', isSong: true, hasAudio: true, hasHud: true } },
      { label: '5. The Shepherds’ Field', href: '../ONightDivine/scene5.html', page: 'scene5.html', tag: 'Scene 5', caps: { page: 'scene5.html', title: '5. The Shepherds’ Field', hasEffect: true, hasStar: true, hasHud: true } },
      { label: '6. Journey of the Magi', href: '../ONightDivine/scene6.html', page: 'scene6.html', tag: 'Scene 6', caps: { page: 'scene6.html', title: '6. Journey of the Magi', hasHud: true } },
      { label: '7. Final Nativity Tableau', href: '../ONightDivine/scene7.html', page: 'scene7.html', tag: 'Scene 7', caps: { page: 'scene7.html', title: '7. Final Nativity Tableau', hasFade: true, hasHud: true, hasAnimals: true } },
      { label: 'Song 4: Joy to the World', href: '../ONightDivine/song3-joy-to-the-world.html', page: 'song3-joy-to-the-world.html', tag: 'Closing', caps: { page: 'song3-joy-to-the-world.html', title: 'Song 4: Joy to the World', isSong: true, hasAudio: true, hasHud: true } },
    ];
    onightCueListRef = cues;

    if (cueList) {
      cueList.innerHTML = cues
        .map(
          (cue) => `
          <button type="button" data-cue-page="${cue.page}" class="btn btn-secondary" style="justify-content: space-between; text-align: left; padding: 10px 12px;">
            <span>${cue.label}</span>
            <span style="opacity: 0.7; font-size: 0.8em;">${cue.tag}</span>
          </button>`
        )
        .join('');

      const cueChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('christmas-program-remote') : null;
      cueList.querySelectorAll<HTMLButtonElement>('[data-cue-page]').forEach((btn, idx) => {
        btn.addEventListener('click', () => {
          const cue = cues[idx];
          applySceneCapabilities(cue.caps);
          void saveCurrentSceneCloud(state.currentCode, cue.page, cue.label);
          const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          if (cueChannel) {
            cueChannel.postMessage({ id, action: 'navigate-to', page: cue.page });
          }
          void sendRemoteCommandCloud(state.currentCode, 'navigate-to', { page: cue.page }, id);
        });
      });

      const cueSelect = document.getElementById('onightDivineCueSelect') as HTMLSelectElement | null;
      if (cueSelect) {
        cueSelect.innerHTML = cues
          .map((cue) => `<option value="${cue.page}">${cue.label} (${cue.tag})</option>`)
          .join('');
        cueSelect.addEventListener('change', () => {
          const cue = cues.find((c) => c.page === cueSelect.value);
          if (!cue) return;
          applySceneCapabilities(cue.caps);
          void saveCurrentSceneCloud(state.currentCode, cue.page, cue.label);
          const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          if (cueChannel) {
            cueChannel.postMessage({ id, action: 'navigate-to', page: cue.page });
          }
          void sendRemoteCommandCloud(state.currentCode, 'navigate-to', { page: cue.page }, id);
        });
      }
    }

    // Default to Intro Screen buttons until an open stage tab reports its state
    applySceneCapabilities(cues[0].caps);
    updateBlackoutButtonUI(isBlackoutActive);
  } else {
    if (subtitle) subtitle.textContent = '2025 Christmas Tour — Remote control for all rooms';
  }

  // Wire Live Stage / Lyrics remote buttons via BroadcastChannel
  if (typeof BroadcastChannel !== 'undefined') {
    const remoteChannel = new BroadcastChannel('christmas-program-remote');
    remoteBroadcastChannel = remoteChannel;
    remoteChannel.addEventListener('message', (event: MessageEvent) => {
      if (event.data?.type === 'scene-state') {
        applySceneCapabilities(event.data as SceneCapabilities);
      } else if (event.data?.type === 'screen-register' && event.data.screenId) {
        const sid = String(event.data.screenId);
        connectedScreens[sid] = {
          id: sid,
          name: String(event.data.screenName || connectedScreens[sid]?.name || sid),
          page: String(event.data.page || ''),
          title: String(event.data.title || ''),
          online: true,
          lastSeen: Date.now(),
        };
        if (typeof event.data.blackedOut === 'boolean') {
          screenBlackoutMap[sid] = event.data.blackedOut;
        }
        renderConnectedScreens();
      }
    });
    document.querySelectorAll<HTMLButtonElement>('[data-remote-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.getAttribute('data-remote-action');
        if (!action) return;
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

        if (action === 'toggle-blackout') {
          const next = !isBlackoutActive;
          isBlackoutActive = next;
          try {
            localStorage.setItem(BLACKOUT_STORAGE_KEY, next ? '1' : '0');
          } catch {
            // Ignore storage errors
          }
          updateBlackoutButtonUI(next);
          updatePreviewBlackoutBadge();
          const allIds = Object.keys(connectedScreens);
          allIds.forEach((sid) => {
            screenBlackoutMap[sid] = next;
          });
          renderConnectedScreens();
          remoteChannel.postMessage({ id, action: 'set-blackout', targetScreenId: 'all', blackedOut: next });
          void saveGlobalBlackoutCloud(state.currentCode, next);
          if (allIds.length) {
            void setAllScreensBlackoutCloud(state.currentCode, allIds, next);
          }
          void sendRemoteCommandCloud(state.currentCode, 'set-blackout', { targetScreenId: 'all', blackedOut: next }, id);
          return;
        }

        // Use idempotent navigate-to for scene-to-scene Prev/Next so it can never double-advance
        if (
          (action === 'next-page' || action === 'prev-page') &&
          getActivePlay() === 'ONightDivine' &&
          !currentONightCaps.isSong &&
          !currentONightCaps.hasIntroBoxes &&
          onightCueListRef.length
        ) {
          const curIdx = onightCueListRef.findIndex((c) => c.page === currentONightPage);
          const delta = action === 'next-page' ? 1 : -1;
          const targetIdx = curIdx === -1 ? 0 : Math.max(0, Math.min(onightCueListRef.length - 1, curIdx + delta));
          const targetCue = onightCueListRef[targetIdx];
          if (targetCue && targetCue.page !== currentONightPage) {
            applySceneCapabilities(targetCue.caps);
            void saveCurrentSceneCloud(state.currentCode, targetCue.page, targetCue.label);
            remoteChannel.postMessage({ id, action: 'navigate-to', page: targetCue.page });
            void sendRemoteCommandCloud(state.currentCode, 'navigate-to', { page: targetCue.page }, id);
          }
          return;
        }

        remoteChannel.postMessage({ id, action });
        void sendRemoteCommandCloud(state.currentCode, action, undefined, id);
      });
    });

    // Wire per-screen blackout list & bulk buttons
    const screensListEl = document.getElementById('connectedScreensList');
    if (screensListEl) {
      screensListEl.addEventListener('click', (e) => {
        const target = e.target as HTMLElement;
        const toggleId = target.getAttribute('data-toggle-screen-blackout');
        if (toggleId) {
          setSingleScreenBlackout(toggleId, !screenBlackoutMap[toggleId]);
          return;
        }
        const renameId = target.getAttribute('data-rename-screen');
        if (renameId) {
          const currentName = connectedScreens[renameId]?.name || renameId;
          const nextName = prompt('Rename this screen (e.g., Stage Projector, Lyrics TV):', currentName);
          if (nextName && nextName.trim()) {
            const trimmed = nextName.trim();
            if (connectedScreens[renameId]) {
              connectedScreens[renameId].name = trimmed;
            }
            renderConnectedScreens();
            remoteChannel.postMessage({
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              action: 'rename-screen',
              targetScreenId: renameId,
              screenName: trimmed,
            });
            if (state.currentCode) {
              void renameScreenCloud(state.currentCode, renameId, trimmed);
            }
          }
          return;
        }
        const removeId = target.getAttribute('data-remove-screen');
        if (removeId) {
          delete connectedScreens[removeId];
          delete screenBlackoutMap[removeId];
          renderConnectedScreens();
          if (state.currentCode) {
            void removeScreenCloud(state.currentCode, removeId);
          }
        }
      });
    }

    document.getElementById('blackoutAllBtn')?.addEventListener('click', () => setAllScreensBlackout(true));
    document.getElementById('clearBlackoutAllBtn')?.addEventListener('click', () => setAllScreensBlackout(false));

    if (activePlay === 'ONightDivine') {
      remoteChannel.postMessage({ action: 'query-scene' });
      remoteChannel.postMessage({ action: 'query-screens' });
    }

    const pad = document.getElementById('glowPositionPad');
    const resetBtn = document.getElementById('glowResetBtn');
    if (pad) {
      let dragging = false;
      const sendPadPos = (clientX: number, clientY: number) => {
        const rect = pad.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = Math.max(0, Math.min(100, Math.round(((clientX - rect.left) / rect.width) * 100)));
        const y = Math.max(0, Math.min(100, Math.round(((clientY - rect.top) / rect.height) * 100)));
        updateGlowPadUI(x, y);
        remoteChannel.postMessage({ action: 'set-glow-pos', x, y });
        void saveGlowPosCloud(state.currentCode, currentONightPage, x, y);
      };

      pad.addEventListener('pointerdown', (e) => {
        dragging = true;
        pad.setPointerCapture(e.pointerId);
        sendPadPos(e.clientX, e.clientY);
      });
      pad.addEventListener('pointermove', (e) => {
        if (dragging) sendPadPos(e.clientX, e.clientY);
      });
      pad.addEventListener('pointerup', (e) => {
        dragging = false;
        if (pad.hasPointerCapture(e.pointerId)) {
          pad.releasePointerCapture(e.pointerId);
        }
      });
      pad.addEventListener('pointercancel', () => {
        dragging = false;
      });
    }
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        updateGlowPadUI(50, 35);
        remoteChannel.postMessage({ action: 'set-glow-pos', x: 50, y: 35 });
        void saveGlowPosCloud(state.currentCode, currentONightPage, 50, 35);
      });
    }

    // Wire Shadow Animal Position & Size controls
    const emitAnimalLayout = () => {
      const layout = animalLayouts[selectedAnimal];
      if (!layout) return;
      updateAnimalPadUI();
      remoteChannel.postMessage({
        action: 'set-animal-layout',
        animal: selectedAnimal,
        x: layout.x,
        y: layout.y,
        size: layout.size,
      });
      void saveAnimalLayoutCloud(state.currentCode, selectedAnimal, layout);
    };

    document.querySelectorAll<HTMLButtonElement>('[data-select-animal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedAnimal = btn.getAttribute('data-select-animal') || 'donkey';
        updateAnimalPadUI();
      });
    });

    const animalSizeSlider = document.getElementById('animalSizeSlider') as HTMLInputElement | null;
    if (animalSizeSlider) {
      animalSizeSlider.addEventListener('input', () => {
        animalLayouts[selectedAnimal].size = Number(animalSizeSlider.value);
        emitAnimalLayout();
      });
    }

    const animalPad = document.getElementById('animalPositionPad');
    if (animalPad) {
      let draggingAnimal = false;
      const sendAnimalPos = (clientX: number, clientY: number) => {
        const rect = animalPad.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        animalLayouts[selectedAnimal].x = Math.max(0, Math.min(100, Math.round(((clientX - rect.left) / rect.width) * 100)));
        animalLayouts[selectedAnimal].y = Math.max(0, Math.min(100, Math.round(((clientY - rect.top) / rect.height) * 100)));
        emitAnimalLayout();
      };
      animalPad.addEventListener('pointerdown', (e) => {
        draggingAnimal = true;
        animalPad.setPointerCapture(e.pointerId);
        sendAnimalPos(e.clientX, e.clientY);
      });
      animalPad.addEventListener('pointermove', (e) => {
        if (draggingAnimal) sendAnimalPos(e.clientX, e.clientY);
      });
      animalPad.addEventListener('pointerup', (e) => {
        draggingAnimal = false;
        if (animalPad.hasPointerCapture(e.pointerId)) {
          animalPad.releasePointerCapture(e.pointerId);
        }
      });
      animalPad.addEventListener('pointercancel', () => {
        draggingAnimal = false;
      });
    }

    const animalResetBtn = document.getElementById('animalResetBtn');
    if (animalResetBtn) {
      animalResetBtn.addEventListener('click', () => {
        const def = DEFAULT_ANIMAL_LAYOUTS[selectedAnimal] || DEFAULT_ANIMAL_LAYOUTS.donkey;
        animalLayouts[selectedAnimal] = { ...def };
        emitAnimalLayout();
      });
    }

    const animalSaveBtn = document.getElementById('animalSaveBtn');
    if (animalSaveBtn) {
      animalSaveBtn.addEventListener('click', () => {
        Object.entries(animalLayouts).forEach(([animal, layout]) => {
          try {
            localStorage.setItem(`onightdivine_animal_layout:${animal}`, JSON.stringify(layout));
          } catch {
            // Ignore storage errors
          }
          remoteChannel.postMessage({
            action: 'set-animal-layout',
            animal,
            x: layout.x,
            y: layout.y,
            size: layout.size,
          });
          void saveAnimalLayoutCloud(state.currentCode, animal, layout);
        });
        const orig = animalSaveBtn.textContent;
        animalSaveBtn.textContent = 'Saved!';
        setTimeout(() => { animalSaveBtn.textContent = orig; }, 1500);
      });
    }

    // Wire Narrator Name variables (local + Firebase cloud sync)
    const narratorInputs = document.querySelectorAll<HTMLInputElement>('[data-narrator-key]');
    const savedNames = loadNarratorNames();
    narratorInputs.forEach((input) => {
      const key = input.getAttribute('data-narrator-key') || '';
      if (savedNames[key]) input.value = savedNames[key];
      input.addEventListener('input', () => {
        const nextNames = loadNarratorNames();
        const val = input.value.trim();
        if (val) {
          nextNames[key] = val;
        } else {
          delete nextNames[key];
        }
        saveNarratorNames(nextNames);
        renderActiveSceneScript(currentONightPage);
        remoteChannel.postMessage({ action: 'update-narrators', names: nextNames });
        void saveNarratorsCloud(state.currentCode, nextNames);
      });
    });

    const resetNarratorsBtn = document.getElementById('resetNarratorsBtn');
    if (resetNarratorsBtn) {
      resetNarratorsBtn.addEventListener('click', () => {
        saveNarratorNames({});
        narratorInputs.forEach((input) => { input.value = ''; });
        renderActiveSceneScript(currentONightPage);
        remoteChannel.postMessage({ action: 'update-narrators', names: {} });
        void saveNarratorsCloud(state.currentCode, {});
      });
    }

    const generateEasyCodeBtn = document.getElementById('generateEasyCodeBtn');
    if (generateEasyCodeBtn) {
      generateEasyCodeBtn.addEventListener('click', () => {
        syncCodeInput.value = generateEasySyncCode();
        syncCodeInput.focus();
      });
    }

    const openSyncMenuBtn = document.getElementById('openSyncMenuBtn');
    if (openSyncMenuBtn) {
      openSyncMenuBtn.addEventListener('click', () => {
        if (!menuPanel.classList.contains('menu-panel--open')) {
          toggleMenu();
        }
      });
    }
  }
}

// Initialize UI
initPlayMode();
updateConnectionUI();
loadSavedCodes();
