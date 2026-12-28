import { FacebookGroupAdapter } from './connectors/FacebookGroupAdapter';
import { closeBackgroundWindow } from './connectors/BackgroundWindow';
import { facebookGroups } from '../shared/facebook';
import { app, powerMonitor, dialog, globalShortcut, ipcMain, session, shell } from 'electron';
import { existsSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  DEFAULT_TRUSTED_FB_AUTHORS,
  EXTENSION_BRIDGE_PORT,
} from '../shared/hcmus-constants';
import { IPC_CHANNELS } from '../shared/ipc-channels';
import type {
  ManualCourseGradeInput,
  ManualItemInput,
  SecretUpdatePayload,
} from '../shared/preload-api';
import type {
  AppSettings,
  ExamScheduleItem,
  ScheduleOverrideItem,
  SearchFilterOptions,
  WeeklyClassSession,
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
import { buildUstodateIcsCalendar } from './export/CalendarIcsExporter';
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
    () => Boolean(repo.getSettings().enableFitMoodle),
    () => ({
      baseUrl: getCurrentSettings().fitMoodleUrl ?? 'https://courses.fit.hcmus.edu.vn',
      icsUrl: getCurrentSettings().fitMoodleIcsUrl,
      sessionConnected: getCurrentSettings().fitMoodleSessionConnected,
    }),
  );
  const facebook = new FacebookGroupAdapter(() => repo.getSettings());
  const webFeeds = new HcmusWebFeedAdapter();
  const fitNews = webFeeds.fitConnector(() =>
    Boolean(repo.getSettings().fitNewsEnabled ?? repo.getSettings().enableFitMoodle),
  );
  const portalAdapter = new HcmusPortalAdapter(
    repo,
    () => Boolean(repo.getSettings().portalSessionConnected),
  );
  const outlookAdapter = new OutlookMailAdapter(
    pipeline,
    () => Boolean(repo.getSettings().outlookSessionConnected),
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
    [webFeeds, hcmusMoodle, fitMoodle, outlookAdapter, portalAdapter, fitNews, facebook],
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
    facebook,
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

    if (process.argv.includes('--profile-idle')) {
      services.coordinator.startScheduler();
      try {
        await new Promise(resolve => setTimeout(resolve, 3000));
        app.getAppMetrics();
        const samples = [];
        for (let i = 0; i < 12; i++) {
          await new Promise(resolve => setTimeout(resolve, 5000));
          const metrics = app.getAppMetrics();
          samples.push({
            processes: metrics.length,
            cpu: metrics.reduce((sum, m) => sum + m.cpu.percentCPUUsage, 0),
            privateMiB: metrics.reduce((sum, m) => sum + (m.memory.privateBytes ?? 0), 0) / 1024,
            workingMiB: metrics.reduce((sum, m) => sum + m.memory.workingSetSize, 0) / 1024,
          });
        }
        console.log('IDLE_PROFILE', JSON.stringify(samples));
      } finally {
        services.coordinator.stopScheduler();
      }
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

  // Heal misrouted FIT Moodle settings stored under general Moodle before split, then clean up duplicates
  const curStartupSettings = services.getCurrentSettings();
  const hasFitGeneralUrl = curStartupSettings.generalMoodleUrl
    ?.toLowerCase()
    .includes('fit.hcmus.edu.vn');
  const hasFitGeneralIcs = curStartupSettings.generalMoodleIcsUrl
    ?.toLowerCase()
    .includes('fit.hcmus.edu.vn');
  if (hasFitGeneralUrl || hasFitGeneralIcs) {
    services.repo.saveSettings({
      ...curStartupSettings,
      generalMoodleUrl: 'https://courses.hcmus.edu.vn',
      generalMoodleIcsUrl: hasFitGeneralIcs
        ? undefined
        : curStartupSettings.generalMoodleIcsUrl,
      fitMoodleIcsUrl:
        curStartupSettings.fitMoodleIcsUrl ??
        (hasFitGeneralIcs ? curStartupSettings.generalMoodleIcsUrl : undefined),
      enableFitMoodle: true,
      moodleSessionConnected: hasFitGeneralUrl
        ? false
        : curStartupSettings.moodleSessionConnected,
    });
    if (hasFitGeneralUrl) {
      void session
        .fromPartition('persist:hcmus-moodle')
        .clearStorageData()
        .catch(() => {});
    }
  }

  services.repo.cleanupLegacyDuplicateItems();
  services.repo.setMetaFlag('dataCleanupVersion', 'v6');
  seedDemoDataIfEnabled(services.repo);

  const emitDomainRefresh = () => {
    const tr = services.repo.getTranscriptOverview();
    services.eventBus.emit('TRANSCRIPT_UPDATED', {
      gpa4: tr.gpa4,
      gpa10: tr.gpa10,
      creditsEarned: tr.totalCreditsEarned,
    });
  };

  const disableDemoOnRealConnect = () => {
    if (services.getCurrentSettings().useDemoData) {
      services.repo.clearDemoData();
      services.repo.saveSettings({
        ...services.getCurrentSettings(),
        useDemoData: false,
      });
    }
  };

  // Start localhost extension receiver
  try {
    await services.bridge.start(EXTENSION_BRIDGE_PORT);
  } catch (err) {
    console.warn('[FbBridge] Port 47821 busy, falling back to ephemeral port:', err);
    await services.bridge.start(0);
  }

  const isCurrentlyQuietHours = (): boolean => {
    const s = services.getCurrentSettings();
    if (!s.quietHoursEnabled) return false;
    const now = new Date();
    const cur = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (s.quietHoursStart <= s.quietHoursEnd) {
      return cur >= s.quietHoursStart && cur <= s.quietHoursEnd;
    }
    return cur >= s.quietHoursStart || cur <= s.quietHoursEnd;
  };

  // Register Windows Toast notifications
  let suppressingDemoToasts = false;
  toastSubscriber = new WindowsToastSubscriber(
    services.eventBus,
    (itemId) => services.windowManager.openMainDesk(itemId),
    () => suppressingDemoToasts,
    isCurrentlyQuietHours,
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
      const normalizedPatch: Partial<AppSettings> = { ...patch };
      if (patch.facebookGroupUrls) {
        const urls = facebookGroups(patch.facebookGroupUrls);
        if (patch.facebookGroupUrls.length && !urls.length) throw new Error('Link nhóm không hợp lệ');
        normalizedPatch.facebookGroupUrls = urls;
      }
      if (
        normalizedPatch.generalMoodleIcsUrl
          ?.toLowerCase()
          .includes('fit.hcmus.edu.vn')
      ) {
        normalizedPatch.fitMoodleIcsUrl =
          normalizedPatch.fitMoodleIcsUrl ?? normalizedPatch.generalMoodleIcsUrl;
        normalizedPatch.generalMoodleIcsUrl = undefined;
        normalizedPatch.enableFitMoodle = true;
      }
      const merged = { ...services.getCurrentSettings(), ...normalizedPatch };
      services.repo.saveSettings(merged);
      if (normalizedPatch.openAtStartup !== undefined) {
        applyWindowsStartupSetting(normalizedPatch.openAtStartup);
        trayController?.refreshMenu();
      }
      if (normalizedPatch.fitNewsEnabled || normalizedPatch.enableFitMoodle || normalizedPatch.fitMoodleIcsUrl || normalizedPatch.generalMoodleIcsUrl) {
        services.coordinator.requestSync();
      }
      if (normalizedPatch.syncIntervalMinutes !== undefined) {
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
        if (payload.generalMoodleToken.trim()) {
          disableDemoOnRealConnect();
          services.coordinator.requestSync();
        }
      }
      if (payload.moodleToken !== undefined && payload.moodleToken.trim()) {
        disableDemoOnRealConnect();
        services.coordinator.requestSync();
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
    async (_e, channel: 'MOODLE' | 'FIT_MOODLE' | 'PORTAL' | 'OUTLOOK' | 'FACEBOOK') => {
      if (channel === 'FACEBOOK') {
        const result = await services.facebook.signIn();
        if (result.ok) {
          disableDemoOnRealConnect();
          services.repo.saveSettings({ ...services.getCurrentSettings(), facebookSessionConnected: true });
          services.coordinator.requestSync();
        }
        return result;
      }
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
          (activeIds) => {
            services.repo.reconcileSourceItems('HCMUS_MOODLE', activeIds);
          },
        );
        if (res.ok) {
          disableDemoOnRealConnect();
          services.coordinator.requestSync();
        }
        emitDomainRefresh();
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
          (activeIds) => {
            services.repo.reconcileSourceItems('FIT_MOODLE', activeIds);
          },
        );
        if (res.ok) {
          disableDemoOnRealConnect();
          services.coordinator.requestSync();
        }
        emitDomainRefresh();
        return { ok: res.ok, message: res.message };
      }
      if (channel === 'PORTAL') {
        const res = await services.portalAdapter.openInteractivePortalWindow(
          () => {
            disableDemoOnRealConnect();
            services.repo.saveSettings({
              ...services.getCurrentSettings(),
              portalSessionConnected: true,
            });
            emitDomainRefresh();
          },
          services.pipeline,
        );
        if (res.synced) services.coordinator.requestSync();
        return { ok: res.synced, message: res.message };
      }
      const res = await services.outlookAdapter.openInteractiveOutlookWindow(
        (count) => {
          if (count > 0) {
            disableDemoOnRealConnect();
            services.repo.saveSettings({
              ...services.getCurrentSettings(),
              outlookSessionConnected: true,
            });
          }
        },
      );
      if (res.ok) {
        disableDemoOnRealConnect();
        services.repo.saveSettings({
          ...services.getCurrentSettings(),
          outlookSessionConnected: true,
        });
        services.coordinator.requestSync();
        emitDomainRefresh();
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

  ipcMain.handle(
    IPC_CHANNELS.DISCONNECT_CHANNEL,
    async (
      _e,
      channel: 'HCMUS_MOODLE' | 'FIT_MOODLE' | 'OUTLOOK' | 'HCMUS_PORTAL' | 'FB_GROUP',
    ) => {
      const partitionByChannel: Partial<Record<typeof channel, string>> = {
        HCMUS_MOODLE: 'persist:hcmus-moodle',
        FIT_MOODLE: 'persist:hcmus-moodle-fit',
        OUTLOOK: 'persist:hcmus-outlook',
        HCMUS_PORTAL: 'persist:hcmus-portal',
        FB_GROUP: 'persist:ustodate-facebook',
      };
      const partition = partitionByChannel[channel];
      if (partition) {
        closeBackgroundWindow(partition);
        await session.fromPartition(partition).clearStorageData().catch(() => {});
      }

      const cur = services.getCurrentSettings();
      if (channel === 'HCMUS_MOODLE') {
        services.vault.deleteSecrets(['generalMoodleToken']);
        services.repo.saveSettings({
          ...cur,
          generalMoodleUrl: 'https://courses.hcmus.edu.vn',
          moodleSessionConnected: false,
          generalMoodleIcsUrl: undefined,
        });
      } else if (channel === 'FIT_MOODLE') {
        services.vault.deleteSecrets(['moodleToken', 'moodleCookie', 'moodlePassword']);
        const mcpCredFile = join(homedir(), '.fit-hcmus-mcp', 'credentials.json');
        if (existsSync(mcpCredFile)) {
          try {
            unlinkSync(mcpCredFile);
          } catch {}
        }
        services.repo.saveSettings({
          ...cur,
          fitMoodleSessionConnected: false,
          fitMoodleIcsUrl: undefined,
          enableFitMoodle: false,
        });
      } else if (channel === 'OUTLOOK') {
        services.outlookAdapter.clearSession();
        services.repo.saveSettings({ ...cur, outlookSessionConnected: false });
      } else if (channel === 'HCMUS_PORTAL') {
        services.portalAdapter.clearSession();
        services.repo.saveSettings({ ...cur, portalSessionConnected: false });
      } else if (channel === 'FB_GROUP') {
        services.repo.saveSettings({
          ...cur,
          facebookSessionConnected: false,
          facebookGroupUrls: [],
        });
      }

      const removedCount = services.repo.clearSourceData(channel);
      emitDomainRefresh();
      return {
        ok: true,
        removedCount,
        settings: services.getCurrentSettings(),
      };
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.CLEAR_CACHED_ITEMS,
    (_e, mode: 'EXPIRED_ONLY' | 'ALL_SYNCED') => {
      const removedCount = services.repo.purgeCachedItems(mode);
      emitDomainRefresh();
      return { removedCount };
    },
  );

  ipcMain.handle(IPC_CHANNELS.REVEAL_EXTENSION_FOLDER, async () => {
    const extPath = app.isPackaged
      ? join(process.resourcesPath, 'extension')
      : resolve(app.getAppPath(), 'extension');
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
    emitDomainRefresh();
  });

  ipcMain.handle(
    IPC_CHANNELS.CREATE_MANUAL_ITEM,
    (_e, input: ManualItemInput) => {
      const timeStr =
        input.time && /^\d{1,2}:\d{2}$/.test(input.time.trim())
          ? input.time.trim().padStart(5, '0')
          : input.category === 'DEADLINE' || input.category === 'HOC_PHI'
            ? '23:59'
            : '08:00';
      const targetIso = `${input.date}T${timeStr}:00+07:00`;
      const isDeadlineType =
        input.category === 'DEADLINE' || input.category === 'HOC_PHI';
      const extId = `manual-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const courseCode = input.courseCode?.trim().toUpperCase() || undefined;
      const cleanTitle = input.title.trim();
      const title =
        courseCode && !cleanTitle.toUpperCase().includes(courseCode)
          ? `[${courseCode}] ${cleanTitle}`
          : cleanTitle;
      const saved = services.repo.upsertItem({
        externalId: extId,
        source: 'MANUAL',
        category: input.category,
        title,
        rawContent: input.note?.trim() || cleanTitle,
        summary: input.note?.trim() || cleanTitle,
        courseCode,
        publishedAt: new Date().toISOString(),
        deadlineAt: isDeadlineType ? targetIso : undefined,
        eventStartAt: isDeadlineType ? undefined : targetIso,
        campus: input.campus,
        locationText: input.locationText?.trim() || undefined,
        registrationUrl: input.registrationUrl?.trim() || undefined,
        attachmentNames: [],
        tags: ['Tự thêm', ...(courseCode ? [courseCode] : [])],
        priorityScore: 90,
        isRead: false,
        isPinned: false,
        isImportant: true,
        summarizedBy: 'LOCAL_HEURISTIC',
        contentHash: extId,
        isDemo: false,
      });
      emitDomainRefresh();
      return saved;
    },
  );

  ipcMain.handle(IPC_CHANNELS.DELETE_ITEM, (_e, id: string) => {
    services.repo.deleteItem(id);
    emitDomainRefresh();
  });

  ipcMain.handle(IPC_CHANNELS.MARK_ALL_ITEMS_READ, () => {
    const updated = services.repo.markAllItemsRead();
    emitDomainRefresh();
    return updated;
  });

  ipcMain.handle(
    IPC_CHANNELS.UPSERT_WEEKLY_CLASS,
    (_e, cls: Omit<WeeklyClassSession, 'id'> & { id?: string }) => {
      const saved = services.repo.upsertWeeklyClass(cls);
      emitDomainRefresh();
      return saved;
    },
  );

  ipcMain.handle(IPC_CHANNELS.DELETE_WEEKLY_CLASS, (_e, id: string) => {
    services.repo.deleteWeeklyClass(id);
    emitDomainRefresh();
  });

  ipcMain.handle(
    IPC_CHANNELS.UPSERT_EXAM_SCHEDULE,
    (_e, exam: Omit<ExamScheduleItem, 'id'> & { id?: string }) => {
      const saved = services.repo.upsertExamSchedule(exam);
      emitDomainRefresh();
      return saved;
    },
  );

  ipcMain.handle(IPC_CHANNELS.DELETE_EXAM_SCHEDULE, (_e, id: string) => {
    services.repo.deleteExamSchedule(id);
    emitDomainRefresh();
  });

  ipcMain.handle(
    IPC_CHANNELS.UPSERT_COURSE_GRADE,
    (_e, grade: ManualCourseGradeInput) => {
      const overview = services.repo.upsertCourseGrade(grade);
      emitDomainRefresh();
      return overview;
    },
  );

  ipcMain.handle(IPC_CHANNELS.DELETE_COURSE_GRADE, (_e, id: string) => {
    const overview = services.repo.deleteCourseGrade(id);
    emitDomainRefresh();
    return overview;
  });

  ipcMain.handle(IPC_CHANNELS.EXPORT_CALENDAR_ICS, async () => {
    const picked = await dialog.showSaveDialog({
      title: 'Xuất lịch USTODATE (.ics)',
      defaultPath: 'ustodate-lich-hoc.ics',
      filters: [{ name: 'iCalendar (.ics)', extensions: ['ics'] }],
    });
    if (picked.canceled || !picked.filePath) {
      return { ok: false, count: 0, canceled: true };
    }
    const { icsText, eventCount } = buildUstodateIcsCalendar({
      items: services.repo.getFeedItems({ limit: 500 }),
      exams: services.repo.getExamSchedules(),
      classes: services.repo.getWeeklyClasses(),
    });
    writeFileSync(picked.filePath, icsText, 'utf8');
    return { ok: true, count: eventCount, path: picked.filePath };
  });

  ipcMain.handle(IPC_CHANNELS.EXPORT_DATA_BACKUP, async () => {
    const picked = await dialog.showSaveDialog({
      title: 'Sao lưu toàn bộ dữ liệu USTODATE (.json)',
      defaultPath: 'ustodate-backup.json',
      filters: [{ name: 'JSON Backup (.json)', extensions: ['json'] }],
    });
    if (picked.canceled || !picked.filePath) {
      return { ok: false, canceled: true };
    }
    const snapshot = services.repo.exportBackupSnapshot();
    writeFileSync(picked.filePath, JSON.stringify(snapshot, null, 2), 'utf8');
    return { ok: true, path: picked.filePath };
  });

  services.coordinator.startScheduler();
  services.coordinator.requestSync();
  powerMonitor.on('resume', () => {
    services.coordinator.checkDeadlines();
    services.coordinator.requestSync();
  });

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
