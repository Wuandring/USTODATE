const DEFAULT_GROUPS = [
  'Phòng Công tác Sinh viên ĐH KHTN',
  'Đoàn Thanh niên - Hội Sinh viên ĐH KHTN',
  'Thông tin Sinh viên ĐH Khoa học Tự nhiên',
  'Sinh viên KHTN - Thông báo Học vụ & ĐRL',
];

const BRIDGE_BASE = 'http://127.0.0.1:47821';

interface BridgeMessage {
  type:
    | 'PING_APP'
    | 'PUSH_FB_POST'
    | 'PUSH_PORTAL_SNAPSHOT'
    | 'PUSH_MOODLE_EVENTS';
  payload?: unknown;
}

async function getConfig(): Promise<{ token: string; pinnedGroups: string[] }> {
  return new Promise((resolve) => {
    chrome.storage.local.get(['token', 'pinnedGroups'], (res) => {
      resolve({
        token: typeof res.token === 'string' ? res.token.trim() : '',
        pinnedGroups: Array.isArray(res.pinnedGroups)
          ? res.pinnedGroups
          : DEFAULT_GROUPS,
      });
    });
  });
}

async function incrementSyncedCount(): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.local.get(['syncedCount'], (res) => {
      const next = (typeof res.syncedCount === 'number' ? res.syncedCount : 0) + 1;
      chrome.storage.local.set({ syncedCount: next }, resolve);
    });
  });
}

chrome.runtime.onMessage.addListener(
  (message: BridgeMessage, _sender, sendResponse) => {
    (async () => {
      try {
        const cfg = await getConfig();
        if (!cfg.token || cfg.token.startsWith('ustodate-local-')) {
          sendResponse({ ok: false, error: 'PAIR_REQUIRED' });
          return;
        }

        if (message.type === 'PING_APP') {
          const res = await fetch(`${BRIDGE_BASE}/api/health`, {
            headers: { 'X-USTODATE-Token': cfg.token },
          });
          const data = await res.json();
          sendResponse({ ok: res.ok && data.app === 'USTODATE', error: data.error });
          return;
        }

        if (message.type === 'PUSH_FB_POST') {
          const res = await fetch(`${BRIDGE_BASE}/api/ingest/fb-post`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-USTODATE-Token': cfg.token,
            },
            body: JSON.stringify(message.payload),
          });
          const data = await res.json();
          if (res.ok && !data.duplicate) {
            await incrementSyncedCount();
          }
          sendResponse({ ok: res.ok, data });
          return;
        }

        if (message.type === 'PUSH_PORTAL_SNAPSHOT') {
          const res = await fetch(`${BRIDGE_BASE}/api/ingest/portal-snapshot`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-USTODATE-Token': cfg.token,
            },
            body: JSON.stringify(message.payload),
          });
          const data = await res.json();
          sendResponse({ ok: res.ok, data });
          return;
        }

        if (message.type === 'PUSH_MOODLE_EVENTS') {
          const res = await fetch(`${BRIDGE_BASE}/api/ingest/moodle-events`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-USTODATE-Token': cfg.token,
            },
            body: JSON.stringify(message.payload),
          });
          const data = await res.json();
          if (res.ok && data.imported > 0) {
            await incrementSyncedCount();
          }
          sendResponse({ ok: res.ok, data });
          return;
        }

        sendResponse({ ok: false, error: 'UNKNOWN_MESSAGE' });
      } catch (err) {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'BRIDGE_UNREACHABLE',
        });
      }
    })();
    return true;
  },
);
