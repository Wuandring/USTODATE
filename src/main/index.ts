import { app, dialog, globalShortcut, ipcMain, shell } from 'electron';
import { join, resolve } from 'node:path';
import {
  DEFAULT_TRUSTED_FB_AUTHORS,
  EXTENSION_BRIDGE_PORT,
} from '../shared/hcmus-constants';
import { IPC_CHANNELS } from '../shared/ipc-channels';
import type { SecretUpdatePayload } from '../shared/preload-api';
import type {
  AppSettings,
  ScheduleOverrideItem,
  SearchFilterOptions,
} from '../shared/types';
import { FbExtensionBridgeAdapter } from './connectors/FbExtensionBridgeAdapter';
import { FitMoodleMcpAdapter } from './connectors/FitMoodleMcpAdapter';
import { HcmusMoodleAdapter } from './connectors/HcmusMoodleAdapter';
import { HcmusPortalAdapter } from './connectors/HcmusPortalAdapter';
import { HcmusWebFeedAdapter } from './connectors/HcmusWebFeedAdapter';
import { OutlookMailAdapter } from './connectors/OutlookMailAdapter';
import { SyncCoordinator } from './connectors/SyncCoordinator';
import { DomainEventBus } from './events/DomainEventBus';
import { WindowsToastSubscriber } from './events/WindowsToastSubscriber';
import {
  applyWindowsStartupSetting,
  TrayController,
} from './lifecycle/TrayController';
import { WindowLifecycleManager } from './lifecycle/WindowLifecycleManager';
import { AttachmentParserRegistry } from './pipeline/AttachmentParsers';
import { IngestionPipeline } from './pipeline/IngestionPipeline';
import {
  FallbackSummarizerStrategy,
  GeminiFlashStrategy,
  LocalHeuristicStrategy,
} from './pipeline/SummarizerStrategies';
import { seedDemoDataIfEnabled } from './seed/demoHcmusData';
import { AcademicRepository } from './storage/AcademicRepository';
import { DatabaseManager } from './storage/DatabaseManager';
import { SecureCredentialStore } from './storage/SecureCredentialStore';

const isHiddenBoot = process.argv.includes('--hidden');
const isSmokeTest = process.argv.includes('--smoke-test');

if (!isSmokeTest) {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
  }
}

let dbManager: DatabaseManager | null = null;
let fbBridge: FbExtensionBridgeAdapter | null = null;
let syncCoordinator: SyncCoordinator | null = null;
let trayController: TrayController | null = null;
let toastSubscriber: WindowsToastSubscriber | null = null;

function buildAppServices(dbPath: string, vaultPath: string) {
  const db = new DatabaseManager(dbPath);
  const repo = new AcademicRepository(db);
  const vault = new SecureCredentialStore(vaultPath);
  const eventBus = new DomainEventBus();
  const windowManager = new WindowLifecycleManager(eventBus);

  const getCurrentSettings = (): AppSettings =>
    repo.getSettings({
      hasGeminiApiKey: vault.hasSecret('geminiApiKey'),
      hasMoodlePassword: vault.hasSecret('moodlePassword'),
      hasMoodleToken: vault.hasSecret('moodleToken'),
      hasMoodleCookie: vault.hasSecret('moodleCookie'),
      hasGeneralMoodleToken: vault.hasSecret('generalMoodleToken'),
    });

  const getTrustedAuthors = () =>
    getCurrentSettings().trustedFbAuthors ?? DEFAULT_TRUSTED_FB_AUTHORS;

  const summarizer = new FallbackSummarizerStrategy(
    new GeminiFlashStrategy(
      () => vault.getSecret('geminiApiKey'),
      fetch,
      getTrustedAuthors,
    ),
    new LocalHeuristicStrategy(getTrustedAuthors),
    () => getCurrentSettings().geminiEnabled && vault.hasSecret('geminiApiKey'),
  );

  const pipeline = new IngestionPipeline(
    repo,
    eventBus,
    summarizer,
    new AttachmentParserRegistry(),
    () => getCurrentSettings().customFilterRule,
    false,
  );

  const hcmusMoodle = new HcmusMoodleAdapter(() => ({
    baseUrl: getCurrentSettings().generalMoodleUrl,
    token: vault.getSecret('generalMoodleToken'),
    icsUrl: getCurrentSettings().generalMoodleIcsUrl,
    sessionConnected: getCurrentSettings().moodleSessionConnected,
  }));
  const fitMoodle = FitMoodleMcpAdapter.fromCredentialStore(
    vault,
    () => getCurrentSettings().moodleUsername,
    undefined,
    () =>
      Boolean(
        getCurrentSettings().enableFitMoodle ||
          vault.hasSecret('moodleToken') ||
          getCurrentSettings().fitMoodleSessionConnected ||
          getCurrentSettings().fitMoodleIcsUrl,
      ),
    () => ({
      icsUrl: getCurrentSettings().fitMoodleIcsUrl,
      sessionConnected: getCurrentSettings().fitMoodleSessionConnected,
    }),
  );
  const webFeeds = new HcmusWebFeedAdapter(() =>
    Boolean(getCurrentSettings().enableFitMoodle),
  );
  const portalAdapter = new HcmusPortalAdapter(
    repo,
    () => Boolean(getCurrentSettings().portalSessionConnected),
  );
  const outlookAdapter = new OutlookMailAdapter(
    pipeline,
    () => Boolean(getCurrentSettings().outlookSessionConnected),
  );

  const bridge = new FbExtensionBridgeAdapter(
    pipeline,
    repo,
    () => getCurrentSettings().extensionPairToken,
    () => {
      const tr = repo.getTranscriptOverview();
      eventBus.emit('TRANSCRIPT_UPDATED', {
        gpa4: tr.gpa4,
        gpa10: tr.gpa10,
        creditsEarned: tr.totalCreditsEarned,
      });
    },
  );

  const coordinator = new SyncCoordinator(
    [hcmusMoodle, webFeeds, portalAdapter, outlookAdapter, fitMoodle],
    pipeline,
    repo,
    eventBus,
    bridge,
    () => windowManager.getActiveWindowCount(),
  );

  return {
    db,
    repo,
    vault,
    eventBus,
    windowManager,
    pipeline,
    portalAdapter,
    outlookAdapter,
    hcmusMoodle,
    fitMoodle,
    bridge,
    coordinator,
    getCurrentSettings,
  };
}

async function runHeadlessSmokeTest(): Promise<void> {
  const services = buildAppServices(
    ':memory:',
    join(app.getPath('temp'), 'ustodate-smoke-vault.json'),
  );
  try {
    // 1. Verify Zero-Window invariant in --hidden mode
    if (isHiddenBoot && services.windowManager.hasActiveWindow()) {
      throw new Error('Zero-window invariant violated under --hidden');
    }

    // 2. Start localhost FB extension bridge on ephemeral port 0
    const port = await services.bridge.start(0);
    if (port <= 0) {
      throw new Error('Bridge failed to bind');
    }

    // 3. Ingest item through pipeline + verify SQLite FTS5 Vietnamese Smart Search
    await services.pipeline.ingest({
      externalId: 'smoke-drl-1',
      source: 'OUTLOOK',
      title: 'Thông báo Điểm rèn luyện tại Cơ sở 2 Linh Trung',
      rawContent: 'Sinh viên nộp minh chứng tại https://hcmus.drl.vn trước 20/12.',
      senderEmail: 'diemrenluyen@hcmus.edu.vn',
      publishedAt: new Date().toISOString(),
    });

    const hits = services.repo.searchItems({ query: 'drl cs2' });
    if (hits.length === 0) {
      throw new Error('FTS5 search did not match smoke-test item');
    }

    console.log(
      `SMOKE_TEST_OK activeWindows=${services.windowManager.getActiveWindowCount()} port=${port} ftsHits=${hits.length}`,
    );
  } finally {
    await services.bridge.stop();
    services.db.close();
  }
}

app.whenReady().then(async () => {
  if (isSmokeTest) {
    try {
      await runHeadlessSmokeTest();
      app.exit(0);
    } catch (err) {
      console.error('SMOKE_TEST_FAILED:', err);
      app.exit(1);
    }
    return;
  }

  const userDataDir = app.getPath('userData');
  const services = buildAppServices(
    join(userDataDir, 'ustodate.db'),
    join(userDataDir, 'vault.enc.json'),
  );

  dbManager = services.db;
  fbBridge = services.bridge;
  syncCoordinator = services.coordinator;

  // Seed initial demo dataset if enabled & database is empty
  seedDemoDataIfEnabled(services.repo);

  // Start localhost extension receiver
  try {
    await services.bridge.start(EXTENSION_BRIDGE_PORT);
  } catch (err) {
    console.warn('[FbBridge] Port 47821 busy, falling back to ephemeral port:', err);
    await services.bridge.start(0);
  }

  // Register Windows Toast notifications
  let suppressingDemoToasts = false;
  toastSubscriber = new WindowsToastSubscriber(
    services.eventBus,
    (itemId) => services.windowManager.openMainDesk(itemId),
    () => suppressingDemoToasts,
  );
  toastSubscriber.start();

  // Initialize System Tray
  trayController = new TrayController(services.repo, {
    openDesk: () => services.windowManager.openMainDesk(),
    openQuickSearch: () => services.windowManager.openQuickSearch(),
    syncAll: () => void services.coordinator.syncAll(),
    quitApp: () => {
      services.windowManager.setQuitting(true);
      app.quit();
    },
  });
  trayController.init();

  // Apply Windows startup setting
  applyWindowsStartupSetting(services.getCurrentSettings().openAtStartup);

  // Global Smart Search shortcut
  globalShortcut.register('CommandOrControl+Shift+U', () => {
    services.windowManager.openQuickSearch();
  });

  // Register IPC Handlers
  ipcMain.handle(
    IPC_CHANNELS.GET_MONTH_CALENDAR,
    (_e, year: number, month1Based: number) =>
      services.repo.getMonthCalendar(year, month1Based),
  );

  ipcMain.handle(IPC_CHANNELS.SEARCH_ITEMS, (_e, options: SearchFilterOptions) =>
    services.repo.searchItems(options),
  );

  ipcMain.handle(IPC_CHANNELS.GET_FEED_ITEMS, (_e, options) =>
    services.repo.getFeedItems(options),
  );

  ipcMain.handle(
    IPC_CHANNELS.MARK_ITEM_READ,
    (_e, id: string, isRead: boolean) => {
      services.repo.markItemRead(id, isRead);
    },
  );

  ipcMain.handle(IPC_CHANNELS.TOGGLE_ITEM_PIN, (_e, id: string) =>
    services.repo.toggleItemPin(id),
  );

  ipcMain.handle(IPC_CHANNELS.GET_TRANSCRIPT, () =>
    services.repo.getTranscriptOverview(),
  );

  ipcMain.handle(IPC_CHANNELS.GET_WEEKLY_SCHEDULE, () =>
    services.repo.getWeeklyClasses(),
  );

  ipcMain.handle(IPC_CHANNELS.GET_EXAM_SCHEDULES, () =>
    services.repo.getExamSchedules(),
  );

  ipcMain.handle(IPC_CHANNELS.GET_SETTINGS, () =>
    services.getCurrentSettings(),
  );

  ipcMain.handle(
    IPC_CHANNELS.UPDATE_SETTINGS,
    (_e, patch: Partial<AppSettings>) => {
      const merged = { ...services.getCurrentSettings(), ...patch };
      services.repo.saveSettings(merged);
      if (patch.openAtStartup !== undefined) {
        applyWindowsStartupSetting(patch.openAtStartup);
        trayController?.refreshMenu();
      }
      if (patch.syncIntervalMinutes !== undefined) {
        services.coordinator.startScheduler();
      }
      return services.getCurrentSettings();
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.SAVE_SECRETS,
    (_e, payload: SecretUpdatePayload) => {
      if (payload.geminiApiKey !== undefined) {
        services.vault.setSecret('geminiApiKey', payload.geminiApiKey);
      }
      if (payload.moodleToken !== undefined) {
        services.vault.setSecret('moodleToken', payload.moodleToken);
      }
      if (payload.moodleCookie !== undefined) {
        services.vault.setSecret('moodleCookie', payload.moodleCookie);
      }
      if (payload.moodlePassword !== undefined) {
        services.vault.setSecret('moodlePassword', payload.moodlePassword);
      }
      if (payload.generalMoodleToken !== undefined) {
        services.vault.setSecret('generalMoodleToken', payload.generalMoodleToken);
      }
      return services.getCurrentSettings();
    },
  );

  ipcMain.handle(IPC_CHANNELS.TOGGLE_DEMO_DATA, (_e, enabled: boolean) => {
    const next = { ...services.getCurrentSettings(), useDemoData: enabled };
    services.repo.saveSettings(next);
    if (!enabled) {
      services.repo.clearDemoData();
    } else {
      suppressingDemoToasts = true;
      seedDemoDataIfEnabled(services.repo);
      suppressingDemoToasts = false;
    }
    services.eventBus.emit('TRANSCRIPT_UPDATED', {
      gpa4: services.repo.getTranscriptOverview().gpa4,
      gpa10: services.repo.getTranscriptOverview().gpa10,
      creditsEarned: services.repo.getTranscriptOverview().totalCreditsEarned,
    });
    return services.getCurrentSettings();
  });

  ipcMain.handle(IPC_CHANNELS.TRIGGER_SYNC_ALL, () =>
    services.coordinator.syncAll(),
  );

  ipcMain.handle(IPC_CHANNELS.GET_SYNC_STATUS, () =>
    services.coordinator.getOverview(),
  );

  ipcMain.handle(
    IPC_CHANNELS.OPEN_INTERACTIVE_AUTH,
    async (_e, channel: 'MOODLE' | 'FIT_MOODLE' | 'PORTAL' | 'OUTLOOK') => {
      if (channel === 'MOODLE') {
        const res = await services.hcmusMoodle.openInteractiveMoodleWindow(
          services.pipeline,
          (connected, discoveredIcsUrl) => {
            services.repo.saveSettings({
              ...services.getCurrentSettings(),
              moodleSessionConnected: connected,
              ...(discoveredIcsUrl ? { generalMoodleIcsUrl: discoveredIcsUrl } : {}),
            });
          },
        );
        services.eventBus.emit('TRANSCRIPT_UPDATED', {
          gpa4: services.repo.getTranscriptOverview().gpa4,
          gpa10: services.repo.getTranscriptOverview().gpa10,
          creditsEarned: services.repo.getTranscriptOverview().totalCreditsEarned,
        });
        return { ok: res.ok, message: res.message };
      }
      if (channel === 'FIT_MOODLE') {
        const res = await services.fitMoodle.openInteractiveFitMoodleWindow(
          services.pipeline,
          (connected, discoveredIcsUrl) => {
            services.repo.saveSettings({
              ...services.getCurrentSettings(),
              enableFitMoodle: true,
              fitMoodleSessionConnected: connected,
              ...(discoveredIcsUrl ? { fitMoodleIcsUrl: discoveredIcsUrl } : {}),
            });
          },
        );
        services.eventBus.emit('TRANSCRIPT_UPDATED', {
          gpa4: services.repo.getTranscriptOverview().gpa4,
          gpa10: services.repo.getTranscriptOverview().gpa10,
          creditsEarned: services.repo.getTranscriptOverview().totalCreditsEarned,
        });
        return { ok: res.ok, message: res.message };
      }
      if (channel === 'PORTAL') {
        const res = await services.portalAdapter.openInteractivePortalWindow(
          () => {
            services.repo.saveSettings({
              ...services.getCurrentSettings(),
              portalSessionConnected: true,
            });
            services.eventBus.emit('TRANSCRIPT_UPDATED', {
              gpa4: services.repo.getTranscriptOverview().gpa4,
              gpa10: services.repo.getTranscriptOverview().gpa10,
              creditsEarned: services.repo.getTranscriptOverview().totalCreditsEarned,
            });
          },
          services.pipeline,
        );
        return { ok: res.synced, message: res.message };
      }
      const res = await services.outlookAdapter.openInteractiveOutlookWindow(
        (count) => {
          if (count > 0) {
            services.repo.saveSettings({
              ...services.getCurrentSettings(),
              outlookSessionConnected: true,
            });
          }
        },
      );
      if (res.ok) {
        services.repo.saveSettings({
          ...services.getCurrentSettings(),
          outlookSessionConnected: true,
        });
      }
      return { ok: res.ok, message: res.message };
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.INGEST_LOCAL_FILES,
    async (_e, filePaths: string[]) => {
      let paths = filePaths;
      if (!paths || paths.length === 0) {
        const picked = await dialog.showOpenDialog({
          title: 'Chọn file thông báo (.pdf, .docx, .xlsx, .eml, .txt) để tóm tắt',
          properties: ['openFile', 'multiSelections'],
          filters: [
            {
              name: 'Tài liệu thông báo',
              extensions: ['pdf', 'docx', 'xlsx', 'xls', 'csv', 'eml', 'txt'],
            },
          ],
        });
        if (picked.canceled) return { processed: 0, titles: [] };
        paths = picked.filePaths;
      }
      return services.outlookAdapter.ingestLocalFiles(paths);
    },
  );

  ipcMain.handle(IPC_CHANNELS.OPEN_EXTERNAL_URL, (_e, url: string) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      return shell.openExternal(url);
    }
    return Promise.resolve();
  });

  ipcMain.handle(IPC_CHANNELS.TEST_GENERAL_MOODLE, () =>
    services.hcmusMoodle.testConnection(),
  );

  ipcMain.handle(IPC_CHANNELS.TEST_FIT_MOODLE, () =>
    services.fitMoodle.testConnection(),
  );

  ipcMain.handle(IPC_CHANNELS.REVEAL_EXTENSION_FOLDER, async () => {
    const extPath = resolve(app.getAppPath(), 'extension');
    await shell.openPath(extPath);
  });

  ipcMain.handle(
    IPC_CHANNELS.UPSERT_SCHEDULE_OVERRIDE,
    (_e, ovr: Omit<ScheduleOverrideItem, 'id'> & { id?: string }) => {
      const saved = services.repo.upsertScheduleOverride({
        ...ovr,
        isDemo: false,
      });
      services.eventBus.emit('TRANSCRIPT_UPDATED', {
        gpa4: services.repo.getTranscriptOverview().gpa4,
        gpa10: services.repo.getTranscriptOverview().gpa10,
        creditsEarned: services.repo.getTranscriptOverview().totalCreditsEarned,
      });
      return saved;
    },
  );

  ipcMain.handle(IPC_CHANNELS.DELETE_SCHEDULE_OVERRIDE, (_e, id: string) => {
    services.repo.deleteScheduleOverride(id);
    services.eventBus.emit('TRANSCRIPT_UPDATED', {
      gpa4: services.repo.getTranscriptOverview().gpa4,
      gpa10: services.repo.getTranscriptOverview().gpa10,
      creditsEarned: services.repo.getTranscriptOverview().totalCreditsEarned,
    });
  });

  // Start periodic sync scheduler
  services.coordinator.startScheduler();

  // Zero-Window Daemon rule: only open UI if NOT launched with --hidden
  if (!isHiddenBoot) {
    services.windowManager.openMainDesk();
  }
});

// Keep background daemon alive even when all windows are closed!
app.on('window-all-closed', () => {
  // Intentionally empty: app remains active in Windows System Tray
});

app.on('before-quit', () => {
  globalShortcut.unregisterAll();
  syncCoordinator?.stopScheduler();
  toastSubscriber?.stop();
  trayController?.destroy();
  void fbBridge?.stop();
  dbManager?.close();
});
