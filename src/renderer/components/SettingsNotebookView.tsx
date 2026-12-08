import React, { useState } from 'react';
import { formatVietnamDateTimeShort } from '../../shared/date-utils';
import { DEFAULT_TRUSTED_FB_AUTHORS } from '../../shared/hcmus-constants';
import type { SecretUpdatePayload } from '../../shared/preload-api';
import type {
  AppSettings,
  FilterRuleNode,
  ItemCategory,
  SyncStatusOverview,
} from '../../shared/types';

type DisconnectableChannel =
  | 'HCMUS_MOODLE'
  | 'FIT_MOODLE'
  | 'OUTLOOK'
  | 'HCMUS_PORTAL'
  | 'FB_GROUP';

interface SettingsNotebookViewProps {
  settings: AppSettings;
  syncStatus: SyncStatusOverview | null;
  onSaveSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSaveSecrets: (payload: SecretUpdatePayload) => Promise<void>;
  onToggleDemoData: (enabled: boolean) => Promise<void>;
  onOpenAuth: (
    channel: 'MOODLE' | 'FIT_MOODLE' | 'PORTAL' | 'OUTLOOK',
  ) => Promise<{ ok: boolean; message: string }>;
  onOpenUrl: (url: string) => void;
  onTestGeneralMoodle: () => Promise<{ ok: boolean; message: string }>;
  onTestFitMoodle: () => Promise<{ ok: boolean; message: string }>;
  onDisconnectChannel: (
    channel: DisconnectableChannel,
  ) => Promise<{ ok: boolean; removedCount: number; settings: AppSettings }>;
  onClearCachedItems: (
    mode: 'EXPIRED_ONLY' | 'ALL_SYNCED',
  ) => Promise<{ removedCount: number }>;
  onExportCalendarIcs: () => Promise<{
    ok: boolean;
    count: number;
    path?: string;
    canceled?: boolean;
  }>;
  onExportDataBackup: () => Promise<{
    ok: boolean;
    path?: string;
    canceled?: boolean;
  }>;
  onRevealExtensionFolder: () => Promise<void>;
}

const DEFAULT_SELECTED_CATS: ItemCategory[] = [
  'DRL',
  'CHUYEN_DE',
  'HOC_PHI',
  'DEADLINE',
  'LICH_THI',
  'GIANG_VIEN',
];
const DEFAULT_FILTER_KEYWORDS =
  'điểm rèn luyện, chuyên đề, đổi phòng, học phí, đăng ký học phần';

function extractFilterUiState(rule: FilterRuleNode): {
  categories: ItemCategory[];
  keywords: string;
} {
  let categories: ItemCategory[] = [];
  const keywordSet = new Set<string>();

  const walk = (node: FilterRuleNode) => {
    if (node.type === 'CATEGORY') {
      categories = Array.from(new Set([...categories, ...node.categories]));
    } else if (node.type === 'KEYWORD') {
      node.keywords.forEach((k) => keywordSet.add(k));
    } else if (node.type === 'AND' || node.type === 'OR') {
      node.children.forEach(walk);
    } else if (node.type === 'NOT') {
      walk(node.child);
    }
  };
  walk(rule);

  return {
    categories: categories.length > 0 ? categories : DEFAULT_SELECTED_CATS,
    keywords:
      keywordSet.size > 0
        ? Array.from(keywordSet).join(', ')
        : DEFAULT_FILTER_KEYWORDS,
  };
}

const FILTER_CATEGORIES: Array<[ItemCategory, string]> = [
  ['DRL', 'Điểm rèn luyện'],
  ['CHUYEN_DE', 'Chuyên đề'],
  ['HOC_PHI', 'Học phí & ĐKHP'],
  ['GIANG_VIEN', 'Giảng viên'],
  ['DEADLINE', 'Hạn nộp'],
  ['LICH_THI', 'Lịch thi'],
  ['HOC_VU', 'Học vụ'],
];

const GENERAL_MOODLE_URL = 'https://courses.hcmus.edu.vn';
const FIT_MOODLE_URL = 'https://courses.fit.hcmus.edu.vn';

export const SettingsNotebookView: React.FC<SettingsNotebookViewProps> = ({
  settings,
  syncStatus,
  onSaveSettings,
  onSaveSecrets,
  onToggleDemoData,
  onOpenAuth,
  onOpenUrl,
  onTestGeneralMoodle,
  onTestFitMoodle,
  onDisconnectChannel,
  onClearCachedItems,
  onExportCalendarIcs,
  onExportDataBackup,
  onRevealExtensionFolder,
}) => {
  const initialFilterState = extractFilterUiState(settings.customFilterRule);
  const [preferredCampus, setPreferredCampus] = useState(settings.preferredCampus);
  const [geminiKey, setGeminiKey] = useState('');

  // 1a. General School Moodle (courses.hcmus.edu.vn)
  const [generalMoodleIcsUrl, setGeneralMoodleIcsUrl] = useState(
    settings.generalMoodleIcsUrl ?? '',
  );
  const [generalMoodleToken, setGeneralMoodleToken] = useState('');
  const [generalMoodleTestMsg, setGeneralMoodleTestMsg] = useState('');

  // 1b. Optional Faculty Moodle (courses.fit.hcmus.edu.vn or another faculty domain)
  const [enableFitMoodle, setEnableFitMoodle] = useState(
    Boolean(
      settings.enableFitMoodle ||
        settings.hasMoodleToken ||
        settings.fitMoodleSessionConnected ||
        settings.fitMoodleIcsUrl,
    ),
  );
  const [fitMoodleUrl, setFitMoodleUrl] = useState(
    settings.fitMoodleUrl ?? FIT_MOODLE_URL,
  );
  const [fitMoodleIcsUrl, setFitMoodleIcsUrl] = useState(
    settings.fitMoodleIcsUrl ?? '',
  );
  const [moodleToken, setMoodleToken] = useState('');
  const [fitMoodleTestMsg, setFitMoodleTestMsg] = useState('');

  const [outlookStatusMsg, setOutlookStatusMsg] = useState('');
  const [portalStatusMsg, setPortalStatusMsg] = useState('');
  const [lecturerText, setLecturerText] = useState(
    settings.lecturerEmails.join('\n'),
  );
  const [fbGroupsText, setFbGroupsText] = useState(
    settings.pinnedFbGroups.join('\n'),
  );
  const [trustedAuthorsText, setTrustedAuthorsText] = useState(
    (settings.trustedFbAuthors ?? DEFAULT_TRUSTED_FB_AUTHORS).join('\n'),
  );
  const [filterKeywords, setFilterKeywords] = useState(initialFilterState.keywords);
  const [selectedCats, setSelectedCats] = useState<ItemCategory[]>(
    initialFilterState.categories,
  );
  const [statusNotice, setStatusNotice] = useState('');

  const flashNotice = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(''), 3500);
  };

  const toggleCategory = (cat: ItemCategory) => {
    setSelectedCats((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    );
  };

  const getStatusFor = (src: string) =>
    syncStatus?.connectors.find((c) => c.source === src);

  const renderChannelMeta = (src: string) => {
    const st = getStatusFor(src);
    if (!st) return null;
    const parts: string[] = [];
    if (st.lastSyncedAt) {
      parts.push(`Cập nhật: ${formatVietnamDateTimeShort(st.lastSyncedAt)}`);
    }
    if ((st.cachedItemCount ?? 0) > 0) {
      parts.push(`Đang lưu ${st.cachedItemCount} mục`);
    }
    if (parts.length === 0 && !st.lastError) return null;
    return (
      <div className="text-[11.5px] text-[var(--ink-muted)] flex flex-col gap-0.5">
        {parts.length > 0 && <span className="font-mono-px">{parts.join(' · ')}</span>}
        {st.lastError && st.connected && (
          <span className="text-[var(--conflict-fg)]">{st.lastError}</span>
        )}
      </div>
    );
  };

  const normalizedFitUrl =
    fitMoodleUrl.trim().replace(/\/+$/, '') || FIT_MOODLE_URL;

  const isGeneralMoodleConnected = Boolean(
    settings.moodleSessionConnected ||
      settings.generalMoodleIcsUrl ||
      settings.hasGeneralMoodleToken ||
      getStatusFor('HCMUS_MOODLE')?.connected,
  );
  const hasGeneralMoodleData =
    isGeneralMoodleConnected ||
    (getStatusFor('HCMUS_MOODLE')?.cachedItemCount ?? 0) > 0;

  const isFitMoodleConnected = Boolean(
    settings.fitMoodleSessionConnected ||
      settings.fitMoodleIcsUrl ||
      settings.hasMoodleToken ||
      getStatusFor('FIT_MOODLE')?.connected,
  );
  const hasFitMoodleData =
    isFitMoodleConnected ||
    (getStatusFor('FIT_MOODLE')?.cachedItemCount ?? 0) > 0;

  const isOutlookConnected = Boolean(
    settings.outlookSessionConnected || getStatusFor('OUTLOOK')?.connected,
  );
  const hasOutlookData =
    isOutlookConnected ||
    (getStatusFor('OUTLOOK')?.cachedItemCount ?? 0) > 0;

  const isPortalConnected = Boolean(
    settings.portalSessionConnected || getStatusFor('HCMUS_PORTAL')?.connected,
  );
  const hasPortalData =
    isPortalConnected ||
    (getStatusFor('HCMUS_PORTAL')?.cachedItemCount ?? 0) > 0;

  const isFbConnected = Boolean(getStatusFor('FB_GROUP')?.connected);
  const hasFbData =
    isFbConnected || (getStatusFor('FB_GROUP')?.cachedItemCount ?? 0) > 0;

  const handleSaveAll = async () => {
    const lecturerEmails = lecturerText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const pinnedFbGroups = fbGroupsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const trustedFbAuthors = trustedAuthorsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const keywords = filterKeywords
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const secretPayload: SecretUpdatePayload = {};
    if (geminiKey.trim()) secretPayload.geminiApiKey = geminiKey.trim();
    if (generalMoodleToken.trim()) {
      secretPayload.generalMoodleToken = generalMoodleToken.trim();
    }
    if (moodleToken.trim()) secretPayload.moodleToken = moodleToken.trim();

    if (Object.keys(secretPayload).length > 0) {
      await onSaveSecrets(secretPayload);
      setGeminiKey('');
      setGeneralMoodleToken('');
      setMoodleToken('');
    }

    const trimmedGeneralIcs = generalMoodleIcsUrl.trim();
    const isFitIcsInGeneralBox = trimmedGeneralIcs
      .toLowerCase()
      .includes('fit.hcmus.edu.vn');
    const resolvedGeneralIcs = isFitIcsInGeneralBox
      ? undefined
      : trimmedGeneralIcs || undefined;
    const resolvedFitIcs = isFitIcsInGeneralBox
      ? trimmedGeneralIcs
      : fitMoodleIcsUrl.trim() || undefined;
    const resolvedEnableFit = enableFitMoodle || isFitIcsInGeneralBox;

    if (isFitIcsInGeneralBox) {
      setGeneralMoodleIcsUrl('');
      setFitMoodleIcsUrl(trimmedGeneralIcs);
      setEnableFitMoodle(true);
    }

    await onSaveSettings({
      preferredCampus,
      generalMoodleUrl: GENERAL_MOODLE_URL,
      generalMoodleIcsUrl: resolvedGeneralIcs,
      fitMoodleUrl: normalizedFitUrl,
      fitMoodleIcsUrl: resolvedFitIcs,
      enableFitMoodle: resolvedEnableFit,
      lecturerEmails,
      pinnedFbGroups,
      trustedFbAuthors,
      customFilterRule: {
        type: 'OR',
        children: [
          { type: 'CATEGORY', categories: selectedCats },
          { type: 'SENDER', patterns: lecturerEmails },
          ...(keywords.length > 0 ? [{ type: 'KEYWORD' as const, keywords }] : []),
          { type: 'HAS_FORM' },
        ],
      },
    });
    flashNotice(
      isFitIcsInGeneralBox
        ? 'Link .ics của Khoa CNTT (courses.fit.hcmus.edu.vn) đã được tự động chuyển sang mục Moodle Khoa để tránh trùng kênh.'
        : 'Đã lưu cài đặt.',
    );
  };

  const handleInteractiveMoodleLogin = async () => {
    await onSaveSettings({ generalMoodleUrl: GENERAL_MOODLE_URL });
    setGeneralMoodleTestMsg('Đang mở cửa sổ đăng nhập Moodle Trường...');
    const res = await onOpenAuth('MOODLE');
    setGeneralMoodleTestMsg(res.message);
  };

  const handleSaveAndTestGeneralMoodle = async () => {
    const trimmedGeneralIcs = generalMoodleIcsUrl.trim();
    if (trimmedGeneralIcs.toLowerCase().includes('fit.hcmus.edu.vn')) {
      setGeneralMoodleIcsUrl('');
      setFitMoodleIcsUrl(trimmedGeneralIcs);
      setEnableFitMoodle(true);
      await onSaveSettings({
        enableFitMoodle: true,
        fitMoodleUrl: FIT_MOODLE_URL,
        fitMoodleIcsUrl: trimmedGeneralIcs,
        generalMoodleIcsUrl: undefined,
      });
      setGeneralMoodleTestMsg(
        'Link .ics này thuộc courses.fit.hcmus.edu.vn — đã tự chuyển sang mục Moodle Khoa CNTT bên dưới để tránh trùng lặp.',
      );
      setFitMoodleTestMsg('Đang kiểm tra kết nối tới Moodle Khoa...');
      const res = await onTestFitMoodle();
      setFitMoodleTestMsg(
        res.ok ? `Kết nối thành công: ${res.message}` : `Chưa nối được: ${res.message}`,
      );
      return;
    }

    await onSaveSettings({
      generalMoodleUrl: GENERAL_MOODLE_URL,
      generalMoodleIcsUrl: trimmedGeneralIcs || undefined,
    });
    if (generalMoodleToken.trim()) {
      await onSaveSecrets({ generalMoodleToken: generalMoodleToken.trim() });
      setGeneralMoodleToken('');
    }
    setGeneralMoodleTestMsg('Đang kiểm tra kết nối Moodle Trường...');
    const res = await onTestGeneralMoodle();
    setGeneralMoodleTestMsg(
      res.ok ? `Kết nối thành công: ${res.message}` : `Chưa nối được: ${res.message}`,
    );
  };

  const handleInteractiveFitMoodleLogin = async () => {
    await onSaveSettings({
      enableFitMoodle: true,
      fitMoodleUrl: normalizedFitUrl,
    });
    setFitMoodleTestMsg('Đang mở cửa sổ đăng nhập Moodle Khoa...');
    const res = await onOpenAuth('FIT_MOODLE');
    setFitMoodleTestMsg(res.message);
  };

  const handleSaveAndTestFitMoodle = async () => {
    await onSaveSettings({
      enableFitMoodle: true,
      fitMoodleUrl: normalizedFitUrl,
      fitMoodleIcsUrl: fitMoodleIcsUrl.trim() || undefined,
    });
    if (moodleToken.trim()) {
      await onSaveSecrets({ moodleToken: moodleToken.trim() });
      setMoodleToken('');
    }
    setFitMoodleTestMsg('Đang kiểm tra kết nối tới Moodle Khoa...');
    const res = await onTestFitMoodle();
    setFitMoodleTestMsg(
      res.ok ? `Kết nối thành công: ${res.message}` : `Chưa nối được: ${res.message}`,
    );
  };

  const handleDisconnect = async (
    channel: DisconnectableChannel,
    setLocalMsg?: (m: string) => void,
  ) => {
    const res = await onDisconnectChannel(channel);
    if (channel === 'HCMUS_MOODLE') {
      setGeneralMoodleIcsUrl('');
      setGeneralMoodleToken('');
    }
    if (channel === 'FIT_MOODLE') {
      setFitMoodleIcsUrl('');
      setMoodleToken('');
      setEnableFitMoodle(false);
    }
    const msg = `Đã hủy liên kết và xóa ${res.removedCount} mục cũ của kênh này.`;
    setLocalMsg?.(msg);
    flashNotice(msg);
  };

  return (
    <div className="flex flex-col gap-4">
      {statusNotice && (
        <div
          className="px-panel px-banner-slide px-4 py-2.5 text-[13.5px] font-semibold"
          style={{ backgroundColor: 'var(--sticky-mint)' }}
        >
          {statusNotice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Column 1: School Channel Connectors */}
        <section className="px-panel p-4 md:p-5 lg:col-span-7 flex flex-col gap-3.5">
          <div className="pb-2 border-b border-[var(--line-subtle)]">
            <h1 className="text-[18px] font-bold">Kết nối các kênh thông tin của trường</h1>
            <p className="text-[13px] text-[var(--ink-muted)] mt-0.5">
              Dành cho sinh viên tất cả các khoa ĐH KHTN — sau khi nối, bấm Làm mới trên thanh trên cùng để đồng bộ
            </p>
          </div>

          {/* Step 1: School Moodle + Optional Separate Faculty Moodle */}
          <div className="p-3.5 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14.5px] font-bold">
                1. Moodle Trường (<code className="font-mono-px text-[13px]">courses.hcmus.edu.vn</code>)
              </h2>
              <span
                className="font-mono-px text-[11.5px] font-semibold px-2 py-0.5 rounded-[3px] border border-[var(--line-subtle)]"
                style={{
                  backgroundColor: isGeneralMoodleConnected
                    ? 'var(--sticky-mint)'
                    : 'var(--paper-cream)',
                }}
              >
                {isGeneralMoodleConnected ? 'Đã kết nối' : 'Chưa nối'}
              </span>
            </div>

            <p className="text-[13px] text-[var(--ink-muted)] leading-relaxed">
              Bấm <strong className="text-[var(--ink-outline)]">Đăng nhập Moodle Trường</strong> để lấy deadline trực tiếp (không cần mã Token). Nếu lớp bạn không học trên trang này thì cứ bỏ qua.
            </p>
            {renderChannelMeta('HCMUS_MOODLE')}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleInteractiveMoodleLogin()}
                className="px-btn px-btn-primary text-[12.5px]"
              >
                Đăng nhập Moodle Trường
              </button>
              {hasGeneralMoodleData && (
                <button
                  type="button"
                  onClick={() =>
                    void handleDisconnect('HCMUS_MOODLE', setGeneralMoodleTestMsg)
                  }
                  className="px-btn text-[12.5px]"
                >
                  Hủy liên kết
                </button>
              )}
            </div>

            {generalMoodleTestMsg && (
              <p className="text-[12.5px] font-medium text-[var(--ink-outline)]">
                {generalMoodleTestMsg}
              </p>
            )}

            <details className="text-[12.5px] text-[var(--ink-muted)]">
              <summary className="cursor-pointer font-semibold text-[var(--ink-outline)] select-none">
                Nâng cao: Dán link Xuất lịch (.ics) hoặc Token Moodle Trường
              </summary>
              <div className="mt-2.5 flex flex-col gap-2 pl-2 border-l-2 border-[var(--line-subtle)]">
                <div className="flex flex-wrap gap-2 items-center">
                  <input
                    type="text"
                    aria-label="Link Xuất lịch .ics Moodle"
                    value={generalMoodleIcsUrl}
                    onChange={(e) => setGeneralMoodleIcsUrl(e.target.value)}
                    placeholder="Dán link Xuất lịch .ics từ courses.hcmus.edu.vn..."
                    className="px-input flex-1 min-w-[210px] text-[12.5px]"
                  />
                  <button
                    type="button"
                    onClick={() => onOpenUrl(`${GENERAL_MOODLE_URL}/calendar/export.php`)}
                    className="px-btn text-[12px]"
                  >
                    Mở trang Xuất lịch (.ics)
                  </button>
                </div>

                <div className="flex flex-wrap gap-2 items-center">
                  <input
                    type="password"
                    aria-label="Mã Moodle Trường"
                    value={generalMoodleToken}
                    onChange={(e) => setGeneralMoodleToken(e.target.value)}
                    placeholder={
                      settings.hasGeneralMoodleToken
                        ? '•••••••••••• (đã lưu token)'
                        : 'Hoặc dán Token (nếu trường bật Web Service)...'
                    }
                    className="px-input flex-1 min-w-[210px] text-[12.5px]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveAndTestGeneralMoodle()}
                    className="px-btn px-btn-primary text-[12px]"
                  >
                    Lưu &amp; Kiểm tra
                  </button>
                </div>
              </div>
            </details>

            {/* Optional separate Faculty Moodle (e.g. courses.fit.hcmus.edu.vn) */}
            <div className="pt-2 border-t border-dashed border-[var(--line-subtle)] flex flex-col gap-2">
              <label className="flex items-center justify-between gap-2 text-[13px] cursor-pointer">
                <span className="font-medium">
                  Dùng thêm Moodle riêng của Khoa (ví dụ Khoa CNTT <code className="font-mono-px">courses.fit.hcmus.edu.vn</code>)
                </span>
                <input
                  type="checkbox"
                  checked={enableFitMoodle}
                  onChange={async (e) => {
                    const checked = e.target.checked;
                    setEnableFitMoodle(checked);
                    await onSaveSettings({ enableFitMoodle: checked });
                  }}
                />
              </label>

              {enableFitMoodle && (
                <div className="flex flex-col gap-2 pt-1 pl-2 border-l-2 border-[var(--line-subtle)]">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      aria-label="Địa chỉ Moodle Khoa"
                      value={fitMoodleUrl}
                      onChange={(e) => setFitMoodleUrl(e.target.value)}
                      placeholder="https://courses.fit.hcmus.edu.vn"
                      className="px-input flex-1 min-w-[200px] text-[12.5px] py-1.5"
                    />
                    <button
                      type="button"
                      onClick={() => void handleInteractiveFitMoodleLogin()}
                      className="px-btn px-btn-primary text-[12.5px]"
                    >
                      Đăng nhập FIT Moodle
                    </button>
                    {hasFitMoodleData && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleDisconnect('FIT_MOODLE', setFitMoodleTestMsg)
                        }
                        className="px-btn text-[12.5px]"
                      >
                        Hủy liên kết
                      </button>
                    )}
                  </div>

                  <details className="text-[12.5px] text-[var(--ink-muted)]">
                    <summary className="cursor-pointer font-semibold text-[var(--ink-outline)] select-none">
                      Nâng cao: Link .ics hoặc mã Token Moodle Khoa
                    </summary>
                    <div className="mt-2 flex flex-col gap-2">
                      <div className="flex flex-wrap gap-2 items-center">
                        <input
                          type="text"
                          aria-label="Link Xuất lịch .ics FIT Moodle"
                          value={fitMoodleIcsUrl}
                          onChange={(e) => setFitMoodleIcsUrl(e.target.value)}
                          placeholder="Dán link Xuất lịch .ics của Moodle Khoa..."
                          className="px-input flex-1 min-w-[200px] text-[12.5px]"
                        />
                        <button
                          type="button"
                          onClick={() => onOpenUrl(`${normalizedFitUrl}/calendar/export.php`)}
                          className="px-btn text-[12px]"
                        >
                          Mở lịch .ics Khoa
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-2 items-center">
                        <input
                          type="password"
                          aria-label="Mã Moodle Khoa CNTT"
                          value={moodleToken}
                          onChange={(e) => setMoodleToken(e.target.value)}
                          placeholder={
                            settings.hasMoodleToken
                              ? '•••••••••••• (đã lưu mã FIT Moodle)'
                              : 'Dán mã courses.fit.hcmus.edu.vn (nếu có)...'
                          }
                          className="px-input flex-1 min-w-[200px] text-[12.5px]"
                        />
                        <button
                          type="button"
                          onClick={() => onOpenUrl(`${normalizedFitUrl}/user/managetoken.php`)}
                          className="px-btn text-[12px]"
                        >
                          Mở trang lấy mã
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSaveAndTestFitMoodle()}
                          className="px-btn text-[12px]"
                        >
                          Lưu &amp; Kiểm tra
                        </button>
                      </div>
                    </div>
                  </details>

                  {fitMoodleTestMsg && (
                    <p className="text-[12.5px] font-medium text-[var(--ink-outline)]">
                      {fitMoodleTestMsg}
                    </p>
                  )}
                  {renderChannelMeta('FIT_MOODLE')}
                </div>
              )}
            </div>
          </div>

          {/* Step 2 & 3: Outlook + Portal */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] flex flex-col justify-between gap-2">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[14.5px] font-bold">2. Mail Outlook trường</h2>
                  <span className="font-mono-px text-[11px] text-[var(--ink-muted)]">
                    {isOutlookConnected ? 'Đã nối' : 'Chưa nối'}
                  </span>
                </div>
                <p className="text-[13px] text-[var(--ink-muted)] mt-1">
                  Đăng nhập <code className="font-mono-px">@student.hcmus.edu.vn</code> (hỗ trợ xác nhận 2 bước) để lọc thư từ giảng viên và phòng ban.
                </p>
                {renderChannelMeta('OUTLOOK')}
                {outlookStatusMsg && (
                  <p className="text-[12px] font-medium text-[var(--ink-outline)] mt-1.5">
                    {outlookStatusMsg}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    setOutlookStatusMsg('Đang mở hộp thư Outlook...');
                    const res = await onOpenAuth('OUTLOOK');
                    setOutlookStatusMsg(res.message);
                  }}
                  className="px-btn px-btn-primary text-[12.5px]"
                >
                  Đăng nhập Outlook
                </button>
                {hasOutlookData && (
                  <button
                    type="button"
                    onClick={() => void handleDisconnect('OUTLOOK', setOutlookStatusMsg)}
                    className="px-btn text-[12.5px]"
                  >
                    Hủy liên kết
                  </button>
                )}
              </div>
            </div>

            <div className="p-3.5 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] flex flex-col justify-between gap-2">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[14.5px] font-bold">3. Portal Sinh viên</h2>
                  <span className="font-mono-px text-[11px] text-[var(--ink-muted)]">
                    {isPortalConnected ? 'Đã nối' : 'Chưa nối'}
                  </span>
                </div>
                <p className="text-[13px] text-[var(--ink-muted)] mt-1">
                  Đăng nhập Portal rồi mở qua mục <strong>Thời khóa biểu</strong>, <strong>Lịch thi</strong> và <strong>Bảng điểm</strong> để đưa lịch học, học phí và GPA về app.
                </p>
                {renderChannelMeta('HCMUS_PORTAL')}
                {portalStatusMsg && (
                  <p className="text-[12px] font-medium text-[var(--ink-outline)] mt-1.5">
                    {portalStatusMsg}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    setPortalStatusMsg('Đang mở Portal Sinh viên...');
                    const res = await onOpenAuth('PORTAL');
                    setPortalStatusMsg(res.message);
                  }}
                  className="px-btn px-btn-primary text-[12.5px]"
                >
                  Đăng nhập Portal
                </button>
                {hasPortalData && (
                  <button
                    type="button"
                    onClick={() => void handleDisconnect('HCMUS_PORTAL', setPortalStatusMsg)}
                    className="px-btn text-[12.5px]"
                  >
                    Hủy liên kết
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Step 4: Facebook Groups & Browser Extension */}
          <div className="p-3.5 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14.5px] font-bold">
                4. Group Facebook &amp; Tiện ích Chrome/Edge
              </h2>
              <span className="font-mono-px text-[11.5px] text-[var(--ink-muted)]">
                {isFbConnected ? 'Đang hoạt động' : 'Chờ tiện ích'}
              </span>
            </div>
            <ol className="text-[13px] text-[var(--ink-muted)] list-decimal pl-5 space-y-0.5">
              <li>
                Mở <code className="font-mono-px">chrome://extensions</code>, bật <strong className="text-[var(--ink-outline)]">Developer mode</strong>, bấm <strong className="text-[var(--ink-outline)]">Load unpacked</strong> và chọn thư mục <code className="font-mono-px">extension</code>.
              </li>
              <li>
                Dán mã ghép nối{' '}
                <strong className="font-mono-px text-[var(--ink-outline)]">
                  {settings.extensionPairToken}
                </strong>{' '}
                vào tiện ích — tự giữ bài thông báo chính thức trên FB và cho phép đẩy trực tiếp Portal/Moodle chỉ bằng 1 bấm.
              </li>
            </ol>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => void onRevealExtensionFolder()}
                className="px-btn text-[12.5px]"
              >
                Mở thư mục tiện ích
              </button>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(settings.extensionPairToken);
                  flashNotice('Đã chép mã ghép nối.');
                }}
                className="px-btn text-[12.5px]"
              >
                Chép mã ghép nối
              </button>
              {hasFbData && (
                <button
                  type="button"
                  onClick={() => void handleDisconnect('FB_GROUP')}
                  className="px-btn text-[12.5px]"
                >
                  Xóa tin Group FB cũ
                </button>
              )}
            </div>
          </div>

          {/* Step 5: Public School Web + Optional Gemini */}
          <div className="p-3.5 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14.5px] font-bold">
                5. Trang tin trường &amp; Tóm tắt tài liệu nâng cao (miễn phí)
              </h2>
              <span className="font-mono-px text-[11.5px] text-[var(--ink-muted)]">
                {settings.hasGeminiApiKey ? 'Đã bật Gemini' : 'Đang tóm tắt cục bộ'}
              </span>
            </div>
            <p className="text-[13px] text-[var(--ink-muted)]">
              Tin từ trang chủ HCMUS và CTSV được lấy tự động không cần tài khoản. Nếu muốn AI tóm tắt mail dài hoặc file PDF/Word mượt hơn, tạo khóa miễn phí tại Google AI Studio rồi dán vào đây:
            </p>
            <div className="flex flex-wrap gap-2 items-center">
              <input
                type="password"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder={
                  settings.hasGeminiApiKey
                    ? '•••••••••••• (đã lưu — dán mới nếu cần đổi)'
                    : 'Dán khóa Google AI Studio (không bắt buộc)'
                }
                className="px-input flex-1 min-w-[210px]"
              />
              <button
                type="button"
                onClick={() => onOpenUrl('https://aistudio.google.com/apikey')}
                className="px-btn text-[12.5px]"
              >
                Tạo khóa miễn phí
              </button>
            </div>
          </div>
        </section>

        {/* Column 2: Filters, Preferences & Data Cleanup */}
        <section className="px-panel p-4 md:p-5 lg:col-span-5 flex flex-col justify-between gap-3.5">
          <div className="flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--line-subtle)]">
              <h2 className="text-[17px] font-bold">Bộ lọc &amp; Thói quen</h2>

              <select
                aria-label="Cơ sở học ưu tiên"
                value={preferredCampus}
                onChange={(e) =>
                  setPreferredCampus(e.target.value as AppSettings['preferredCampus'])
                }
                className="px-input text-[12.5px] font-semibold py-1"
              >
                <option value="CS2">Ưu tiên: CS2 Linh Trung</option>
                <option value="CS1">Ưu tiên: CS1 Nguyễn Văn Cừ</option>
                <option value="BOTH">Ưu tiên: Cả hai cơ sở</option>
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-semibold">
                Các nhóm tin muốn giữ lại
              </span>
              <div className="flex flex-wrap gap-1.5">
                {FILTER_CATEGORIES.map(([cat, label]) => {
                  const active = selectedCats.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleCategory(cat)}
                      className={`px-btn py-1 px-2.5 text-[12.5px] ${
                        active ? 'px-btn-primary' : ''
                      }`}
                      style={{
                        backgroundColor: active
                          ? 'var(--accent-active)'
                          : 'var(--paper-soft)',
                        boxShadow: 'none',
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[12.5px] font-semibold">
                Email thầy cô hoặc phòng ban muốn ưu tiên
              </label>
              <textarea
                rows={3}
                value={lecturerText}
                onChange={(e) => setLecturerText(e.target.value)}
                className="px-input text-[13px]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1">
                <label className="text-[12.5px] font-semibold">
                  Tên các Group FB theo dõi
                </label>
                <textarea
                  rows={3}
                  value={fbGroupsText}
                  onChange={(e) => setFbGroupsText(e.target.value)}
                  className="px-input text-[13px]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[12.5px] font-semibold">
                  Tên người hay đăng thông báo ở Group
                </label>
                <textarea
                  rows={3}
                  value={trustedAuthorsText}
                  onChange={(e) => setTrustedAuthorsText(e.target.value)}
                  className="px-input text-[13px]"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[12.5px] font-semibold">
                Từ khóa quan tâm thêm (cách nhau bởi dấu phẩy)
              </label>
              <input
                type="text"
                value={filterKeywords}
                onChange={(e) => setFilterKeywords(e.target.value)}
                className="px-input"
              />
            </div>

            <div className="pt-2 border-t border-[var(--line-subtle)] flex flex-col gap-2 text-[13.5px]">
              <label className="flex items-center justify-between cursor-pointer">
                <span>Dùng con trỏ chuột cánh buồm USTODATE</span>
                <input
                  type="checkbox"
                  checked={settings.useCustomCursor ?? true}
                  onChange={(e) =>
                    void onSaveSettings({ useCustomCursor: e.target.checked })
                  }
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>Tự mở chạy nền khi bật máy Windows</span>
                <input
                  type="checkbox"
                  checked={settings.openAtStartup}
                  onChange={(e) =>
                    void onSaveSettings({ openAtStartup: e.target.checked })
                  }
                />
              </label>
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span>Tần suất tự cập nhật</span>
                <select
                  aria-label="Tần suất tự cập nhật"
                  value={settings.syncIntervalMinutes}
                  onChange={(e) =>
                    void onSaveSettings({ syncIntervalMinutes: Number(e.target.value) })
                  }
                  className="px-input py-1 text-[12.5px]"
                >
                  <option value={10}>10 phút</option>
                  <option value={15}>15 phút</option>
                  <option value={30}>30 phút</option>
                  <option value={60}>60 phút</option>
                </select>
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>
                  Không làm phiền ban đêm ({settings.quietHoursStart}–{settings.quietHoursEnd})
                </span>
                <input
                  type="checkbox"
                  checked={settings.quietHoursEnabled}
                  onChange={(e) =>
                    void onSaveSettings({ quietHoursEnabled: e.target.checked })
                  }
                />
              </label>
              {settings.quietHoursEnabled && (
                <div className="flex items-center justify-end gap-2 text-[12.5px]">
                  <span className="text-[var(--ink-muted)]">Từ</span>
                  <input
                    type="time"
                    aria-label="Giờ bắt đầu yên lặng"
                    value={settings.quietHoursStart}
                    onChange={(e) =>
                      void onSaveSettings({ quietHoursStart: e.target.value })
                    }
                    className="px-input py-0.5 text-[12px]"
                  />
                  <span className="text-[var(--ink-muted)]">đến</span>
                  <input
                    type="time"
                    aria-label="Giờ kết thúc yên lặng"
                    value={settings.quietHoursEnd}
                    onChange={(e) =>
                      void onSaveSettings({ quietHoursEnd: e.target.value })
                    }
                    className="px-input py-0.5 text-[12px]"
                  />
                </div>
              )}
              <label className="flex items-center justify-between cursor-pointer">
                <span>Hiển thị dữ liệu ví dụ để xem thử</span>
                <input
                  type="checkbox"
                  checked={settings.useDemoData}
                  onChange={(e) => void onToggleDemoData(e.target.checked)}
                />
              </label>
            </div>

            {/* Backup & Cleanup */}
            <div className="pt-2 border-t border-[var(--line-subtle)] flex flex-col gap-2">
              <span className="text-[12.5px] font-semibold text-[var(--ink-muted)]">
                Sao lưu &amp; Dọn dữ liệu cũ
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await onExportCalendarIcs();
                    if (!res.canceled && res.ok) {
                      flashNotice(`Đã xuất ${res.count} sự kiện ra file .ics.`);
                    }
                  }}
                  className="px-btn text-[12.5px]"
                >
                  Xuất lịch (.ics)
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await onExportDataBackup();
                    if (!res.canceled && res.ok) {
                      flashNotice('Đã lưu bản sao lưu JSON.');
                    }
                  }}
                  className="px-btn text-[12.5px]"
                >
                  Sao lưu (.json)
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await onClearCachedItems('EXPIRED_ONLY');
                    flashNotice(`Đã xóa ${res.removedCount} hạn nộp đã qua.`);
                  }}
                  className="px-btn text-[12.5px]"
                >
                  Xóa hạn nộp đã qua
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await onClearCachedItems('ALL_SYNCED');
                    flashNotice(`Đã xóa ${res.removedCount} tin đã đồng bộ (giữ lại tin đã ghim).`);
                  }}
                  className="px-btn text-[12.5px]"
                >
                  Xóa toàn bộ tin cũ
                </button>
              </div>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={() => void handleSaveAll()}
              className="px-btn px-btn-primary px-5 py-2"
            >
              Lưu thay đổi
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
