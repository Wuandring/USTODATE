import { ChecklistRow, sourceCheck } from './SettingsChecklist';
import { facebookGroups } from '../../shared/facebook';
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
    channel: 'MOODLE' | 'FIT_MOODLE' | 'PORTAL' | 'OUTLOOK' | 'FACEBOOK',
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

function MoodleGuide() {
  return (
    <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed text-[13px] text-[var(--ink-outline)]">
      <li>Đăng nhập đúng trang Moodle đang dùng cho môn học. Chọn <strong>một</strong> trong hai cách dưới đây.</li>
      <li><strong>Link lịch</strong> · Bấm nút mở trang xuất lịch bên dưới, chọn tất cả sự kiện và khoảng thời gian cần theo dõi. Bấm <strong>Get calendar URL</strong> (Lấy URL lịch), sao chép cả đường dẫn HTTPS vào ô đầu. Nếu tải về một tệp .ics, quay lại và chọn nút lấy URL.</li>
      <li><strong>Token</strong> · Bấm <strong>Mở trang lấy mã</strong> hoặc vào ảnh đại diện → Tùy chọn (Preferences) → Khóa bảo mật (Security keys). Chép mã Web services của Moodle mobile vào ô thứ hai. Nếu chỉ thấy RSS hoặc không có mục này, dùng link lịch hoặc đăng nhập trực tiếp.</li>
      <li>Bấm <strong>Lưu &amp; Kiểm tra</strong>, rồi <strong>Làm mới</strong>. Đối chiếu một hạn nộp trong Lịch với môn học trên Moodle. Nếu thiếu, kiểm tra khoảng ngày và đúng trang Trường hay Khoa.</li>
      <li>Giữ kín cả link và mã. Đừng dán mật khẩu, mã OTP hay chụp màn hình gửi cho người khác.</li>
    </ol>
  );
}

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
  const [keyMessage, setKeyMessage] = useState('');
  const [geminiKey, setGeminiKey] = useState('');

  // 1a. General School Moodle (courses.hcmus.edu.vn)
  const [generalMoodleIcsUrl, setGeneralMoodleIcsUrl] = useState(
    settings.generalMoodleIcsUrl ?? '',
  );
  const [generalMoodleToken, setGeneralMoodleToken] = useState('');
  const [generalMoodleTestMsg, setGeneralMoodleTestMsg] = useState('');

  // 1b. Optional Faculty Moodle (courses.fit.hcmus.edu.vn or another faculty domain)
  const [enableFitMoodle, setEnableFitMoodle] = useState(Boolean(settings.enableFitMoodle));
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
  const [groupLinks, setGroupLinks] = useState((settings.facebookGroupUrls ?? []).join('\n'));
  const [facebookMsg, setFacebookMsg] = useState('');
  const [connectingFb, setConnectingFb] = useState(false);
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
    if (st.source === 'HCMUS_PORTAL' && st.itemsSyncedLastRun > 0) {
      parts.push('Đã đọc ' + st.itemsSyncedLastRun + ' mục trong lần gần nhất');
    }
    if (st.lastSyncedAt) {
      parts.push(`Lần thành công gần nhất · ${formatVietnamDateTimeShort(st.lastSyncedAt)}`);
    }
    if ((st.cachedItemCount ?? 0) > 0) {
      parts.push(`Đang lưu ${st.cachedItemCount} mục`);
    }
    if (st.connected && !st.lastSyncedAt && !st.lastError) {
      parts.push(syncStatus?.isSyncing ? 'Đang kiểm tra dữ liệu…' : 'Chưa có lần đồng bộ thành công');
    }
    if (parts.length === 0 && !st.lastError) return null;
    return (
      <div className="text-[11.5px] text-[var(--ink-muted)] flex flex-col gap-0.5">
        {parts.length > 0 && <span className="font-mono-px">{parts.join(' · ')}</span>}
        {st.lastError && (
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

  const isFbConnected = Boolean(settings.facebookSessionConnected && settings.facebookGroupUrls?.length);
  const hasFbData =
    isFbConnected || (getStatusFor('FB_GROUP')?.cachedItemCount ?? 0) > 0;

  const handleSaveFilters = async () => {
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

    await onSaveSettings({
      preferredCampus,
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
    flashNotice('Đã lưu bộ lọc.');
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
      setGeneralMoodleIcsUrl(settings.generalMoodleIcsUrl ?? '');
      setFitMoodleIcsUrl(trimmedGeneralIcs);
      setEnableFitMoodle(true);
      setFitMoodleUrl(FIT_MOODLE_URL);
      await onSaveSettings({
        enableFitMoodle: true,
        fitMoodleUrl: FIT_MOODLE_URL,
        fitMoodleIcsUrl: trimmedGeneralIcs,
      });
      setGeneralMoodleTestMsg(
        'Link .ics này thuộc courses.fit.hcmus.edu.vn — đã tự chuyển sang mục Moodle Khoa. Mở mục đó để xem kết quả kiểm tra.',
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
    if (!window.confirm('Xóa dữ liệu đã nhập từ kênh này trên máy? Các mục tự thêm vẫn được giữ.')) return;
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
    if (channel === 'FB_GROUP') {
      setGroupLinks('');
      setFacebookMsg('Đã tắt đồng bộ nhóm trong app.');
    }
    const msg = `Đã hủy liên kết và xóa ${res.removedCount} mục cũ của kênh này.`;
    setLocalMsg?.(msg);
    flashNotice(msg);
  };
  const [active, toggle] = useState<string | null>(null);
  const accordion = { active, toggle };
  const check = (id: string, linked: boolean, enabled = true) =>
    sourceCheck(getStatusFor(id), linked, Boolean(syncStatus?.isSyncing), enabled);
  const sources = {
    moodle: check('HCMUS_MOODLE', isGeneralMoodleConnected),
    outlook: check('OUTLOOK', isOutlookConnected),
    portal: check('HCMUS_PORTAL', isPortalConnected),
    web: check('HCMUS_WEB', true),
    facebook: check('FB_GROUP', isFbConnected),
    fit: check('FIT_WEB', true, Boolean(settings.fitNewsEnabled ?? settings.enableFitMoodle)),
    faculty: check('FIT_MOODLE', isFitMoodleConnected, enableFitMoodle),
  };
  const checks = Object.values(sources);
  const successes = checks.filter(c => c.state === 'ok').length;
  const errors = checks.filter(c => c.state === 'error').length;

  return (
    <div className="flex flex-col gap-4">
      {statusNotice && (
        <div
          role="status" className="sticky top-2 z-10 px-panel px-banner-slide px-4 py-2.5 text-[13.5px] font-semibold"
          style={{ backgroundColor: 'var(--sticky-mint)' }}
        >
          {statusNotice}
        </div>
      )}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="text-[19px] font-bold">Cài đặt</h1>
        <span className="text-[13px] text-[var(--ink-muted)]">
          {syncStatus?.isSyncing ? 'Đang cập nhật…' : 'Tự cập nhật mỗi ' + settings.syncIntervalMinutes + ' phút khi app chạy'}
        </span>
      </div>
      <div className="setup-grid">
        <section className="px-panel">
          <h2 className="setup-head">Nguồn tin
            <span aria-live="polite">{successes} đã đồng bộ{errors > 0 && <b className="text-[var(--conflict-fg)]"> · {errors} cần kiểm tra</b>}</span>
          </h2>
          <ChecklistRow {...accordion} id="moodle" title="Moodle Trường" hint="Hạn nộp trên courses.hcmus.edu.vn" check={sources.moodle}>
            {renderChannelMeta('HCMUS_MOODLE')}
            <ol>
              <li>Bấm <strong>Đăng nhập Moodle Trường</strong>. Dùng tài khoản học tập trên courses.hcmus.edu.vn. Đăng nhập trực tiếp không cần token.</li>
              <li>Chờ danh sách môn học hiện ra và app xác nhận đăng nhập, sau đó đóng cửa sổ đăng nhập.</li>
              <li>Bấm <strong>Làm mới</strong>, mở Lịch và đối chiếu một hạn nộp. Nếu lớp học trên courses.fit.hcmus.edu.vn, mở mục <strong>Moodle Khoa</strong>.</li>
            </ol>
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
              <MoodleGuide />
              <div className="mt-2.5 flex flex-col gap-2 pl-2 border-l-2 border-[var(--line-subtle)]">
                <div className="flex flex-wrap gap-2 items-center">
                  <input
                    type="password" autoComplete="off"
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
                    onClick={() => onOpenUrl(GENERAL_MOODLE_URL + '/user/managetoken.php')}
                    className="px-btn text-[12px]"
                  >
                    Mở trang lấy mã
                  </button>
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
          </ChecklistRow>
          <ChecklistRow {...accordion} id="outlook" title="Outlook" hint="Thư của giảng viên và phòng ban" check={sources.outlook}>
            {renderChannelMeta('OUTLOOK')}
            {outlookStatusMsg && (
              <p className="text-[12px] font-medium text-[var(--ink-outline)] mt-1.5">
                {outlookStatusMsg}
              </p>
            )}
            <ol>
              <li>Bấm <strong>Đăng nhập Outlook</strong> và chọn tài khoản Microsoft đuôi @student.hcmus.edu.vn. Nếu thấy hộp thư cá nhân, hãy chuyển tài khoản.</li>
              <li>Xác nhận hai bước nếu được yêu cầu. Chờ danh sách thư hiện ra và app xác nhận, rồi đóng cửa sổ đăng nhập.</li>
              <li>Bấm <strong>Làm mới</strong> và tìm tiêu đề thư gần đây trong Hộp tin. App đọc danh sách thư đến và mục Khác nếu có. Thư chuyển sang thư mục riêng hoặc phần bị thu gọn có thể bị sót.</li>
            </ol>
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
          </ChecklistRow>
          <ChecklistRow {...accordion} id="portal" title="Portal Sinh viên" hint="Thời khóa biểu, lịch thi, điểm và học phí" check={sources.portal}>
            {renderChannelMeta('HCMUS_PORTAL')}
            {portalStatusMsg && (
              <p className="text-[12px] font-medium text-[var(--ink-outline)] mt-1.5">
                {portalStatusMsg}
              </p>
            )}
            <ol>
              <li>Bấm <strong>Đăng nhập Portal</strong>. Dùng tài khoản sinh viên trên student.hcmus.edu.vn và hoàn tất bước xác thực nếu có.</li>
              <li>Chờ app nhận diện menu học vụ rồi đóng cửa sổ đăng nhập. Nếu chỉ thấy màn hình đăng nhập, hãy thử lại.</li>
              <li>Bấm <strong>Làm mới</strong>, mở Học vụ và đối chiếu lịch học hoặc lịch thi. App chỉ đọc được các mục nhận diện được từ menu của bạn.</li>
            </ol>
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
          </ChecklistRow>
          <ChecklistRow {...accordion} id="facebook" title="Nhóm Facebook" hint="Thông báo lớp và nhóm bạn chọn" check={sources.facebook}>
            {renderChannelMeta('FB_GROUP')}
            <ol>
              <li>Vào trang chính của từng nhóm bạn đã tham gia. Sao chép địa chỉ dạng <code>https://www.facebook.com/groups/123456789/</code>. Link bài viết hoặc link chia sẻ sẽ bị từ chối.</li>
              <li>Dán mỗi dòng một nhóm. Bấm <strong>Lưu nhóm và đăng nhập Facebook</strong>. Dùng tài khoản xem được các nhóm này.</li>
              <li>Đợi app báo đã đọc được nhóm đầu tiên rồi đóng cửa sổ. Bấm <strong>Làm mới</strong> và tìm tin của từng nhóm trong Hộp tin. Nếu thiếu, kiểm tra lại link và quyền xem nhóm.</li>
            </ol>
            <p>App tự kiểm tra khi Chrome đóng. Bài bị ẩn hoặc thu gọn có thể bị sót. Nếu bật Gemini, nội dung bài có thể được gửi tới Google.</p>
            <label className="text-[13px] font-semibold" htmlFor="group-links">Link nhóm cần tự đồng bộ, mỗi dòng một link</label>
            <textarea id="group-links" className="px-input text-[13px]" rows={3}
              placeholder="https://www.facebook.com/groups/123456789/"
              value={groupLinks} onChange={e => setGroupLinks(e.target.value)} />
            <div className="flex flex-wrap gap-2">
              <button type="button" className="px-btn px-btn-primary text-[12.5px]" disabled={connectingFb}
                onClick={async () => {
                  const urls = facebookGroups(groupLinks.split('\n'));
                  if (!urls.length) {
                    setFacebookMsg('Mỗi dòng cần một link https://www.facebook.com/groups/tên-nhóm/ hoặc ID nhóm trong link. Không dùng link bài viết.');
                    return;
                  }
                  setConnectingFb(true);
                  try {
                    await onSaveSettings({ facebookGroupUrls: urls });
                    setGroupLinks(urls.join('\n'));
                    setFacebookMsg('Đang mở nhóm đầu tiên để xác nhận quyền xem…');
                    const result = await onOpenAuth('FACEBOOK');
                    setFacebookMsg(result.message);
                  } catch {
                    setFacebookMsg('Không mở được Facebook. Kiểm tra kết nối và thử lại.');
                  } finally { setConnectingFb(false); }
                }}>{connectingFb ? 'Chờ xác nhận…' : 'Lưu nhóm và đăng nhập Facebook'}</button>
              {hasFbData && <button type="button" className="px-btn text-[12.5px]"
                onClick={() => void handleDisconnect('FB_GROUP')}>Ngắt kết nối và xóa tin nhóm</button>}
            </div>
            {facebookMsg && <p role="status" className="text-[13px]">{facebookMsg}</p>}
          </ChecklistRow>
          <ChecklistRow {...accordion} id="web" title="Tin trường &amp; CTSV" hint="Thông báo công khai HCMUS" check={sources.web}>
            {renderChannelMeta('HCMUS_WEB')}
            <ol>
              <li>Nguồn này luôn bật và không cần tài khoản hay khóa API. Bấm <strong>Làm mới</strong> để kiểm tra ngay.</li>
              <li>Mở Hộp tin, tìm tiêu đề thông báo của trường. Nếu có lỗi, kiểm tra mạng và thời điểm thành công gần nhất ở trên.</li>
            </ol>
          </ChecklistRow>
          <ChecklistRow {...accordion} id="fit" title="Tin FIT" hint="Tin công khai của Khoa CNTT" check={sources.fit}>
            {(settings.fitNewsEnabled ?? settings.enableFitMoodle) && (
              <div className="text-[12px]">Trang tin FIT{renderChannelMeta('FIT_WEB')}</div>
            )}
            <ol>
              <li>Đánh dấu ô bên dưới. App lưu ngay, không cần tài khoản Moodle Khoa.</li>
              <li>Bấm <strong>Làm mới</strong> rồi tìm tin FIT trong Hộp tin. Muốn nhận cả hạn nộp môn học, bật thêm Moodle Khoa.</li>
            </ol>
            <label className="flex items-center gap-2 text-[13px]">
              <input type="checkbox" checked={settings.fitNewsEnabled ?? Boolean(settings.enableFitMoodle)}
                onChange={e => void onSaveSettings({ fitNewsEnabled: e.target.checked })} />
              Tự lấy tin công khai Khoa CNTT (FIT), độc lập với Moodle Khoa
            </label>
          </ChecklistRow>
          <ChecklistRow {...accordion} id="faculty" title="Moodle Khoa" hint="Hạn nộp trên Moodle riêng của khoa" check={sources.faculty}>
            <ol>
              <li>Bật ô bên dưới nếu môn học có trang Moodle riêng. Với Khoa CNTT, giữ địa chỉ <code>https://courses.fit.hcmus.edu.vn</code>.</li>
              <li>Bấm <strong>Đăng nhập FIT Moodle</strong>, đăng nhập và đợi app nhận diện tài khoản trước khi đóng cửa sổ.</li>
              <li>Bấm <strong>Làm mới</strong> rồi đối chiếu hạn nộp trong Lịch. Nếu không đăng nhập trực tiếp được, mở Nâng cao để dùng link lịch hoặc token của Khoa.</li>
            </ol>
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
                  await onSaveSettings({
                      enableFitMoodle: checked,
                      fitNewsEnabled: settings.fitNewsEnabled ?? Boolean(settings.enableFitMoodle),
                    });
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
                  <MoodleGuide />
                  <div className="mt-2 flex flex-col gap-2">
                    <div className="flex flex-wrap gap-2 items-center">
                      <input
                        type="password" autoComplete="off"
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
          </ChecklistRow>
        </section>
        <section className="px-panel">
          <h2 className="setup-head">Tùy chỉnh <span>Không bắt buộc</span></h2>
          <ChecklistRow {...accordion} id="background" title="Chạy nền &amp; thông báo" hint="Khởi động, tần suất, giờ yên lặng"
            check={{state: 'option', label: settings.openAtStartup ? 'Tự khởi động' : 'Mở thủ công'}}>
            <ol>
              <li>Bật tự mở cùng Windows để nhận tin ngay khi đăng nhập máy. Giữ app chạy dưới khay hệ thống. Nếu thoát hẳn, đồng bộ sẽ dừng.</li>
              <li>Chọn khoảng cách giữa hai lần kiểm tra. App cũng kiểm tra khi khởi động và khi máy thức dậy. Nếu một nguồn lỗi, app thử lại sau 2 phút.</li>
              <li>Chọn giờ yên lặng để tạm ẩn thông báo. Tin vẫn về Hộp tin. Các thay đổi ở đây được lưu ngay.</li>
            </ol>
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
                  Tắt thông báo, vẫn đồng bộ ({settings.quietHoursStart}–{settings.quietHoursEnd})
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
          </ChecklistRow>
          <ChecklistRow {...accordion} id="filters" title="Bộ lọc &amp; cơ sở" hint="Nhóm tin, người gửi và từ khóa"
            check={{state: 'option', label: settings.customFilterRule ? 'Đã thiết lập' : 'Mặc định'}}>
            <ol>
              <li>Chọn cơ sở và các nhóm tin cần theo dõi. Giữ các nhóm quan trọng như học vụ và hạn nộp.</li>
              <li>Nhập mỗi email, tên nhóm hoặc tên người đăng trên một dòng. Tách từ khóa bằng dấu phẩy, ví dụ “học phí, lịch thi”.</li>
              <li>Bấm <strong>Lưu thay đổi</strong>. Để thêm nguồn Facebook, dùng mục Nhóm Facebook.</li>
            </ol>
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
                  Tên nhóm dùng cho bộ lọc tiện ích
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
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => void handleSaveFilters()}
                className="px-btn px-btn-primary px-5 py-2"
              >
                Lưu thay đổi
              </button>
            </div>
          </ChecklistRow>
          <ChecklistRow {...accordion} id="gemini" title="Gemini" hint="Tóm tắt tin bằng AI của Google"
            check={{state: settings.hasGeminiApiKey ? 'ok' : 'option', label: settings.hasGeminiApiKey ? 'Đã lưu khóa' : 'Dùng cục bộ'}}>
            <p className="text-[13px] text-[var(--ink-muted)]">
              Mặc định app tóm tắt trên máy. Khi bật Gemini, nội dung tin, thư và văn bản trích từ tệp có thể được gửi tới Google. Chi phí tùy hạn mức và dự án của bạn.
            </p>
            <strong>Cách lấy API key từ Google AI Studio</strong>
            <ol className="list-decimal pl-5 space-y-1">
              <li>Bấm <strong>Mở Google AI Studio</strong> bên dưới, đăng nhập tài khoản Google được phép dùng Gemini API.</li>
              <li>Trong API Keys, chọn khóa của dự án cá nhân hoặc bấm <strong>Create API key</strong>. Chọn hoặc tạo dự án, xác nhận tạo khóa rồi bấm Copy.</li>
              <li>Dán vào ô dưới và bấm <strong>Lưu khóa</strong>. “Đã lưu khóa” chỉ xác nhận lưu trên máy. Nếu API lỗi, app tự dùng bộ tóm tắt cục bộ.</li>
              <li>Không chia sẻ khóa. Nếu lộ, thu hồi khóa trong AI Studio rồi thay khóa mới ở đây.</li>
            </ol>
            <p>Để ngừng dùng Gemini trên máy này, bấm <strong>Xóa khóa</strong>. App sẽ tiếp tục tóm tắt cục bộ.</p>
            <div className="flex flex-wrap gap-2 items-center">
              <input
                type="password"
                aria-label="Khóa Gemini API"
                autoComplete="off"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder={
                  settings.hasGeminiApiKey
                    ? '•••••••••••• (đã lưu — dán mới nếu cần đổi)'
                    : 'Dán khóa Google AI Studio (không bắt buộc)'
                }
                className="px-input w-full"
              />
              <button
                type="button"
                onClick={() => onOpenUrl('https://aistudio.google.com/apikey')}
                className="px-btn text-[12.5px]"
              >
                Mở Google AI Studio
              </button>
              <button type="button" className="px-btn text-[12.5px]" disabled={!geminiKey.trim()}
                onClick={async () => {
                  await onSaveSecrets({ geminiApiKey: geminiKey.trim() });
                  setGeminiKey('');
                  setKeyMessage('Đã lưu khóa trên máy.');
                }}>Lưu khóa</button>
              {settings.hasGeminiApiKey && <button type="button" className="px-btn text-[12.5px]"
                onClick={async () => {
                  await onSaveSecrets({ geminiApiKey: '' });
                  setGeminiKey('');
                  setKeyMessage('Đã xóa khóa trên máy. App sẽ tóm tắt cục bộ.');
                }}>Xóa khóa</button>}
              <span role="status" className="text-[13px]">{keyMessage}</span>
            </div>
          </ChecklistRow>
          <ChecklistRow {...accordion} id="extension" title="Tiện ích Chrome/Edge" hint="Ghim bài Facebook thủ công"
            check={{state: syncStatus?.extensionConnectedRecently ? 'ok' : 'option', label: syncStatus?.extensionConnectedRecently ? 'Vừa kết nối' : 'Tùy chọn'}}>
            <p>Chỉ cài nếu muốn ghim bài khi duyệt web. Đồng bộ nhóm tự động không cần tiện ích này.</p>
            <ol className="text-[13px] text-[var(--ink-muted)] list-decimal pl-5 space-y-0.5">
              <li>
                Bấm <strong>Mở thư mục tiện ích</strong>. Trong Chrome mở <code>chrome://extensions</code> hoặc trong Edge mở <code>edge://extensions</code>. Bật Chế độ nhà phát triển, chọn <strong>Load unpacked</strong> và chọn thư mục chứa manifest.json.
              </li>
              <li>Bấm <strong>Chép mã ghép nối</strong>. Mở biểu tượng tiện ích USTODATE bên cạnh thanh địa chỉ rồi dán vào ô Mã ghép nối. Nhập tên nhóm cần theo dõi, mỗi dòng một tên.</li>
              <li>Bấm <strong>Lưu cấu hình</strong> rồi <strong>Kiểm tra kết nối</strong>. Khi thấy “Đã kết nối”, mở nhóm và cuộn đến bài cần đọc. App chỉ nhận các bài tiện ích thấy khi bạn mở trang.</li>
              <li>Nếu chưa nối, giữ app chạy trên cùng máy rồi thử lại. Có thể chép thủ công trong <details><summary className="cursor-pointer underline">Xem mã ghép nối</summary><code className="select-all">{settings.extensionPairToken}</code></details></li>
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
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(settings.extensionPairToken);
                    flashNotice('Đã chép mã ghép nối.');
                  } catch {
                    flashNotice('Mở Xem mã ghép nối và chép thủ công.');
                  }
                }}
                className="px-btn text-[12.5px]"
              >
                Chép mã ghép nối
              </button>
            </div>
          </ChecklistRow>
          <ChecklistRow {...accordion} id="data" title="Sao lưu &amp; dọn dữ liệu" hint="Xuất lịch, lưu bản sao hoặc xóa tin"
            check={{state: 'option', label: 'Trên máy'}}>
            <ol>
              <li>Dùng <strong>Xuất lịch</strong> để nhập tệp .ics vào ứng dụng lịch. Dùng <strong>Sao lưu</strong> để lưu dữ liệu .json ở nơi riêng tư trước khi dọn.</li>
              <li>Chọn xóa hạn đã qua nếu vẫn cần xem tin và lịch sắp tới. Xóa toàn bộ tin cũ sẽ xóa cả hạn sắp tới đã đồng bộ, giữ lại mục ghim và việc tự thêm.</li>
            </ol>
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
                  if (!window.confirm('Xóa cả tin và hạn nộp sắp tới đã đồng bộ? Mục ghim và việc tự thêm vẫn được giữ.')) return;
                  const res = await onClearCachedItems('ALL_SYNCED');
                  flashNotice(`Đã xóa ${res.removedCount} tin đã đồng bộ (giữ lại tin đã ghim).`);
                }}
                className="px-btn text-[12.5px]"
              >
                Xóa toàn bộ tin cũ
              </button>
            </div>
          </ChecklistRow>
        </section>
      </div>
    </div>
  );
};
