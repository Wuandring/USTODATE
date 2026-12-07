import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '../shared/ipc-channels';
import type { UstodateBridgeApi } from '../shared/preload-api';

const api: UstodateBridgeApi = {
  getMonthCalendar: (year, month1Based) =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_MONTH_CALENDAR, year, month1Based),
  searchItems: (options) =>
    ipcRenderer.invoke(IPC_CHANNELS.SEARCH_ITEMS, options),
  getFeedItems: (options) =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_FEED_ITEMS, options),
  markItemRead: (id, isRead) =>
    ipcRenderer.invoke(IPC_CHANNELS.MARK_ITEM_READ, id, isRead),
  toggleItemPin: (id) =>
    ipcRenderer.invoke(IPC_CHANNELS.TOGGLE_ITEM_PIN, id),
  getTranscript: () => ipcRenderer.invoke(IPC_CHANNELS.GET_TRANSCRIPT),
  getWeeklySchedule: () => ipcRenderer.invoke(IPC_CHANNELS.GET_WEEKLY_SCHEDULE),
  getExamSchedules: () => ipcRenderer.invoke(IPC_CHANNELS.GET_EXAM_SCHEDULES),
  getSettings: () => ipcRenderer.invoke(IPC_CHANNELS.GET_SETTINGS),
  updateSettings: (patch) =>
    ipcRenderer.invoke(IPC_CHANNELS.UPDATE_SETTINGS, patch),
  saveSecrets: (payload) =>
    ipcRenderer.invoke(IPC_CHANNELS.SAVE_SECRETS, payload),
  toggleDemoData: (enabled) =>
    ipcRenderer.invoke(IPC_CHANNELS.TOGGLE_DEMO_DATA, enabled),
  triggerSyncAll: () => ipcRenderer.invoke(IPC_CHANNELS.TRIGGER_SYNC_ALL),
  getSyncStatus: () => ipcRenderer.invoke(IPC_CHANNELS.GET_SYNC_STATUS),
  openInteractiveAuth: (channel) =>
    ipcRenderer.invoke(IPC_CHANNELS.OPEN_INTERACTIVE_AUTH, channel),
  ingestLocalFiles: (filePaths) =>
    ipcRenderer.invoke(IPC_CHANNELS.INGEST_LOCAL_FILES, filePaths),
  openExternalUrl: (url) =>
    ipcRenderer.invoke(IPC_CHANNELS.OPEN_EXTERNAL_URL, url),
  testGeneralMoodleConnection: () =>
    ipcRenderer.invoke(IPC_CHANNELS.TEST_GENERAL_MOODLE),
  testFitMoodleConnection: () =>
    ipcRenderer.invoke(IPC_CHANNELS.TEST_FIT_MOODLE),
  disconnectChannel: (channel) =>
    ipcRenderer.invoke(IPC_CHANNELS.DISCONNECT_CHANNEL, channel),
  clearCachedItems: (mode) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLEAR_CACHED_ITEMS, mode),
  revealExtensionFolder: () =>
    ipcRenderer.invoke(IPC_CHANNELS.REVEAL_EXTENSION_FOLDER),
  upsertScheduleOverride: (ovr) =>
    ipcRenderer.invoke(IPC_CHANNELS.UPSERT_SCHEDULE_OVERRIDE, ovr),
  deleteScheduleOverride: (id) =>
    ipcRenderer.invoke(IPC_CHANNELS.DELETE_SCHEDULE_OVERRIDE, id),

  onQuickSearchRequested: (cb) => {
    const listener = () => cb();
    ipcRenderer.on(IPC_CHANNELS.OPEN_QUICK_SEARCH_EVENT, listener);
    return () => ipcRenderer.off(IPC_CHANNELS.OPEN_QUICK_SEARCH_EVENT, listener);
  },
  onFocusItemRequested: (cb) => {
    const listener = (_e: unknown, itemId: string) => cb(itemId);
    ipcRenderer.on(IPC_CHANNELS.FOCUS_ITEM_EVENT, listener);
    return () => ipcRenderer.off(IPC_CHANNELS.FOCUS_ITEM_EVENT, listener);
  },
  onDomainUpdated: (cb) => {
    const listener = () => cb();
    ipcRenderer.on(IPC_CHANNELS.DOMAIN_UPDATED_EVENT, listener);
    return () => ipcRenderer.off(IPC_CHANNELS.DOMAIN_UPDATED_EVENT, listener);
  },
  onSyncStatusChanged: (cb) => {
    const listener = (_e: unknown, status: Parameters<typeof cb>[0]) => cb(status);
    ipcRenderer.on(IPC_CHANNELS.SYNC_STATUS_EVENT, listener);
    return () => ipcRenderer.off(IPC_CHANNELS.SYNC_STATUS_EVENT, listener);
  },
};

contextBridge.exposeInMainWorld('ustodate', api);
