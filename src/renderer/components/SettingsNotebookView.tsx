import React, { useState } from 'react';
import { DEFAULT_TRUSTED_FB_AUTHORS } from '../../shared/hcmus-constants';
import type { SecretUpdatePayload } from '../../shared/preload-api';
import type {
  AppSettings,
  ItemCategory,
  SyncStatusOverview,
} from '../../shared/types';

interface SettingsNotebookViewProps {
  settings: AppSettings;
  syncStatus: SyncStatusOverview | null;
  onSaveSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSaveSecrets: (payload: SecretUpdatePayload) => Promise<void>;
  onToggleDemoData: (enabled: boolean) => Promise<void>;
  onOpenAuth: (
    channel: 'MOODLE' | 'FIT_MOODLE' | 'PORTAL' | 'OUTLOOK',
  ) => Promise<{ ok: boolean; message: string }>;
  onSyncAll: () => Promise<void>;
  onOpenUrl: (url: string) => void;
  onTestGeneralMoodle: () => Promise<{ ok: boolean; message: string }>;
  onTestFitMoodle: () => Promise<{ ok: boolean; message: string }>;
  onRevealExtensionFolder: () => Promise<void>;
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
  onSyncAll,
  onOpenUrl,
  onTestGeneralMoodle,
  onTestFitMoodle,
  onRevealExtensionFolder,
}) => {
  const [preferredCampus, setPreferredCampus] = useState(settings.preferredCampus);
  const [geminiKey, setGeminiKey] = useState('');
  const [generalMoodleUrl, setGeneralMoodleUrl] = useState(
    settings.generalMoodleUrl ?? GENERAL_MOODLE_URL,
  );
  const [generalMoodleIcsUrl, setGeneralMoodleIcsUrl] = useState(
    settings.generalMoodleIcsUrl ?? '',
  );
  const [generalMoodleToken, setGeneralMoodleToken] = useState('');
  const [generalMoodleTestMsg, setGeneralMoodleTestMsg] = useState('');

  const [enableFitMoodle, setEnableFitMoodle] = useState(
    Boolean(
      settings.enableFitMoodle ||
        settings.hasMoodleToken ||
        settings.fitMoodleSessionConnected,
    ),
  );
  const [fitMoodleIcsUrl, setFitMoodleIcsUrl] = useState(
    settings.fitMoodleIcsUrl ?? '',
  );
  const [moodleToken, setMoodleToken] = useState('');
  const [fitMoodleTestMsg, setFitMoodleTestMsg] = useState('');
  const [outlookStatusMsg, setOutlookStatusMsg] = useState('');
  const [portalStatusMsg, setPortalStatusMsg] = useState('');
  const [moodleUsername, setMoodleUsername] = useState(
    settings.moodleUsername ?? '',
  );
  const [lecturerText, setLecturerText] = useState(
    settings.lecturerEmails.join('\n'),
  );
  const [fbGroupsText, setFbGroupsText] = useState(
    settings.pinnedFbGroups.join('\n'),
  );
  const [trustedAuthorsText, setTrustedAuthorsText] = useState(
    (settings.trustedFbAuthors ?? DEFAULT_TRUSTED_FB_AUTHORS).join('\n'),
  );
  const [filterKeywords, setFilterKeywords] = useState(
    'điểm rèn luyện, chuyên đề, đổi phòng, học phí, đăng ký học phần',
  );
  const [selectedCats, setSelectedCats] = useState<ItemCategory[]>([
    'DRL',
    'CHUYEN_DE',
    'HOC_PHI',
    'DEADLINE',
    'LICH_THI',
    'GIANG_VIEN',
  ]);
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

  const normalizedGeneralUrl =
    generalMoodleUrl.trim().replace(/\/+$/, '') || GENERAL_MOODLE_URL;

  const isMoodleConnected = Boolean(
    settings.moodleSessionConnected ||
      settings.generalMoodleIcsUrl ||
      settings.hasGeneralMoodleToken ||
      getStatusFor('HCMUS_MOODLE')?.connected,
  );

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

    await onSaveSettings({
      preferredCampus,
      generalMoodleUrl: normalizedGeneralUrl,
      generalMoodleIcsUrl: generalMoodleIcsUrl.trim() || undefined,
      fitMoodleIcsUrl: fitMoodleIcsUrl.trim() || undefined,
      enableFitMoodle,
      moodleUsername: moodleUsername.trim() || undefined,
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
    flashNotice('Đã lưu cài đặt.');
  };

  const handleInteractiveMoodleLogin = async () => {
    await onSaveSettings({ generalMoodleUrl: normalizedGeneralUrl });
    setGeneralMoodleTestMsg('Đang mở cửa sổ đăng nhập Moodle...');
    const res = await onOpenAuth('MOODLE');
    setGeneralMoodleTestMsg(res.message);
  };

  const handleSaveAndTestGeneralMoodle = async () => {
    await onSaveSettings({
      generalMoodleUrl: normalizedGeneralUrl,
      generalMoodleIcsUrl: generalMoodleIcsUrl.trim() || undefined,
    });
    if (generalMoodleToken.trim()) {
      await onSaveSecrets({ generalMoodleToken: generalMoodleToken.trim() });
      setGeneralMoodleToken('');
    }
    setGeneralMoodleTestMsg('Đang kiểm tra kết nối Moodle...');
    const res = await onTestGeneralMoodle();
    setGeneralMoodleTestMsg(
      res.ok ? `Kết nối thành công: ${res.message}` : `Chưa nối được: ${res.message}`,
    );
  };

  const handleInteractiveFitMoodleLogin = async () => {
    await onSaveSettings({ enableFitMoodle: true });
    setFitMoodleTestMsg('Đang mở cửa sổ đăng nhập FIT Moodle...');
    const res = await onOpenAuth('FIT_MOODLE');
    setFitMoodleTestMsg(res.message);
  };

  const handleSaveAndTestFitMoodle = async () => {
    await onSaveSettings({
      enableFitMoodle: true,
      fitMoodleIcsUrl: fitMoodleIcsUrl.trim() || undefined,
    });
    if (moodleToken.trim()) {
      await onSaveSecrets({ moodleToken: moodleToken.trim() });
      setMoodleToken('');
    }
    setFitMoodleTestMsg('Đang kiểm tra kết nối tới Moodle Khoa CNTT...');
    const res = await onTestFitMoodle();
    setFitMoodleTestMsg(
      res.ok ? `Kết nối thành công: ${res.message}` : `Chưa nối được: ${res.message}`,
    );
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
        {/* Column 1: Friendly Guide to Connect Real School Channels (All HCMUS Faculties) */}
        <section className="px-panel p-4 md:p-5 lg:col-span-7 flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--line-subtle)]">
            <div>
              <h1 className="text-[18px] font-bold">Kết nối các kênh thông tin của trường</h1>
              <p className="text-[13px] text-[var(--ink-muted)] mt-0.5">
                Dành cho sinh viên tất cả các khoa ĐH KHTN — chỉ cần nối một lần để tự động cập nhật
              </p>
            </div>
            <button
              type="button"
              onClick={() => void onSyncAll()}
              className="px-btn px-btn-primary text-[12.5px]"
            >
              Cập nhật ngay
            </button>
          </div>

          {/* Step 1: Zero-Token 1-Click Moodle Login + Optional .ics / FIT MCP */}
          <div className="p-3.5 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14.5px] font-bold">
                1. Moodle Trường / Khoa (tùy chọn — không cần mã Token)
              </h2>
              <span
                className="font-mono-px text-[11.5px] font-semibold px-2 py-0.5 rounded-[3px] border border-[var(--line-subtle)]"
                style={{
                  backgroundColor: isMoodleConnected
                    ? 'var(--sticky-mint)'
                    : 'var(--paper-cream)',
                }}
              >
                {isMoodleConnected ? 'Đã kết nối' : 'Chưa nối'}
              </span>
            </div>

            <p className="text-[13px] text-[var(--ink-muted)] leading-relaxed">
              Trang <em>Khóa bảo mật</em> của Moodle Trường thường bị ẩn hoặc lớp bạn chưa có môn trên đó. Bạn chỉ cần bấm{' '}
              <strong className="text-[var(--ink-outline)]">Đăng nhập Moodle</strong> (giống như lúc đăng nhập Outlook/Portal), hoặc có thể bỏ qua nếu giảng viên không giao bài trên Moodle.
            </p>

            {/* Quick Faculty Presets + Editable URL */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="px-segment-group" role="group" aria-label="Chọn nhanh trang Moodle">
                <button
                  type="button"
                  onClick={() => setGeneralMoodleUrl(GENERAL_MOODLE_URL)}
                  className={`px-segment-btn text-[12px] py-1 px-2.5 ${
                    normalizedGeneralUrl === GENERAL_MOODLE_URL ? 'is-active' : ''
                  }`}
                >
                  Moodle Trường
                </button>
                <button
                  type="button"
                  onClick={() => setGeneralMoodleUrl(FIT_MOODLE_URL)}
                  className={`px-segment-btn text-[12px] py-1 px-2.5 ${
                    normalizedGeneralUrl === FIT_MOODLE_URL ? 'is-active' : ''
                  }`}
                >
                  Moodle Khoa CNTT
                </button>
              </div>

              <input
                type="text"
                aria-label="Địa chỉ Moodle Trường"
                value={generalMoodleUrl}
                onChange={(e) => setGeneralMoodleUrl(e.target.value)}
                placeholder="https://courses.hcmus.edu.vn"
                className="px-input flex-1 min-w-[200px] text-[12.5px] py-1.5"
              />

              <button
                type="button"
                onClick={() => void handleInteractiveMoodleLogin()}
                className="px-btn px-btn-primary text-[12.5px]"
              >
                Đăng nhập Moodle
              </button>
            </div>

            {generalMoodleTestMsg && (
              <p className="text-[12.5px] font-medium text-[var(--ink-outline)]">
                {generalMoodleTestMsg}
              </p>
            )}

            {/* Collapsible Advanced: .ics Calendar Export URL or Token */}
            <details className="text-[12.5px] text-[var(--ink-muted)]">
              <summary className="cursor-pointer font-semibold text-[var(--ink-outline)] select-none">
                Nâng cao: Dán link Xuất lịch (.ics) hoặc mã Token (nếu có)
              </summary>
              <div className="mt-2.5 flex flex-col gap-2 pl-2 border-l-2 border-[var(--line-subtle)]">
                <div className="flex flex-wrap gap-2 items-center">
                  <input
                    type="text"
                    aria-label="Link Xuất lịch .ics Moodle"
                    value={generalMoodleIcsUrl}
                    onChange={(e) => setGeneralMoodleIcsUrl(e.target.value)}
                    placeholder="Dán link Xuất lịch .ics từ Moodle (calendar/export.php)..."
                    className="px-input flex-1 min-w-[210px] text-[12.5px]"
                  />
                  <button
                    type="button"
                    onClick={() => onOpenUrl(`${normalizedGeneralUrl}/calendar/export.php`)}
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
                        : 'Hoặc dán mã Token 32 ký tự (nếu trang có hỗ trợ)...'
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

            {/* Optional FIT MCP toggle */}
            <div className="pt-2 border-t border-dashed border-[var(--line-subtle)] flex flex-col gap-2">
              <label className="flex items-center justify-between gap-2 text-[13px] cursor-pointer">
                <span className="font-medium">
                  Dùng thêm Moodle riêng của Khoa CNTT (<code className="font-mono-px">courses.fit.hcmus.edu.vn</code>)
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
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12.5px] text-[var(--ink-muted)]">
                      Cách nhanh nhất: đăng nhập trực tiếp để tránh lỗi khóa quyền API của token.
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleInteractiveFitMoodleLogin()}
                      className="px-btn px-btn-primary text-[12.5px]"
                    >
                      Đăng nhập FIT Moodle
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2 items-center">
                    <input
                      type="text"
                      aria-label="Link Xuất lịch .ics FIT Moodle"
                      value={fitMoodleIcsUrl}
                      onChange={(e) => setFitMoodleIcsUrl(e.target.value)}
                      placeholder="Hoặc dán link Xuất lịch .ics từ courses.fit.hcmus.edu.vn..."
                      className="px-input flex-1 min-w-[200px] text-[12.5px]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onOpenUrl('https://courses.fit.hcmus.edu.vn/calendar/export.php')
                      }
                      className="px-btn text-[12px]"
                    >
                      Mở lịch .ics FIT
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
                      onClick={() =>
                        onOpenUrl('https://courses.fit.hcmus.edu.vn/user/managetoken.php')
                      }
                      className="px-btn text-[12px]"
                    >
                      Mở trang lấy mã FIT
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveAndTestFitMoodle()}
                      className="px-btn text-[12px]"
                    >
                      Lưu &amp; Kiểm tra FIT
                    </button>
                  </div>
                  {fitMoodleTestMsg && (
                    <p className="text-[12.5px] font-medium text-[var(--ink-outline)]">
                      {fitMoodleTestMsg}
                    </p>
                  )}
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
                    {settings.outlookSessionConnected || getStatusFor('OUTLOOK')?.connected
                      ? 'Đã nối'
                      : 'Chưa nối'}
                  </span>
                </div>
                <p className="text-[13px] text-[var(--ink-muted)] mt-1">
                  Đăng nhập tài khoản <code className="font-mono-px">@student.hcmus.edu.vn</code> (hỗ trợ xác nhận 2 bước). Khi vào hộp thư, ứng dụng tự lọc thư từ thầy cô và phòng ban.
                </p>
                {outlookStatusMsg && (
                  <p className="text-[12px] font-medium text-[var(--ink-outline)] mt-1.5">
                    {outlookStatusMsg}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={async () => {
                  setOutlookStatusMsg('Đang mở hộp thư Outlook...');
                  const res = await onOpenAuth('OUTLOOK');
                  setOutlookStatusMsg(res.message);
                }}
                className="px-btn px-btn-primary text-[12.5px] self-start"
              >
                Đăng nhập Outlook
              </button>
            </div>

            <div className="p-3.5 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] flex flex-col justify-between gap-2">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[14.5px] font-bold">3. Portal Sinh viên</h2>
                  <span className="font-mono-px text-[11px] text-[var(--ink-muted)]">
                    {settings.portalSessionConnected || getStatusFor('HCMUS_PORTAL')?.connected
                      ? 'Đã nối'
                      : 'Chưa nối'}
                  </span>
                </div>
                <p className="text-[13px] text-[var(--ink-muted)] mt-1">
                  Đăng nhập Portal rồi mở lần lượt mục <strong>Thời khóa biểu</strong>, <strong>Lịch thi</strong> và <strong>Bảng điểm</strong> để đưa lịch học, học phí và GPA về app.
                </p>
                {portalStatusMsg && (
                  <p className="text-[12px] font-medium text-[var(--ink-outline)] mt-1.5">
                    {portalStatusMsg}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={async () => {
                  setPortalStatusMsg('Đang mở Portal Sinh viên...');
                  const res = await onOpenAuth('PORTAL');
                  setPortalStatusMsg(res.message);
                }}
                className="px-btn px-btn-primary text-[12.5px] self-start"
              >
                Đăng nhập Portal
              </button>
            </div>
          </div>

          {/* Step 4: Facebook Groups */}
          <div className="p-3.5 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14.5px] font-bold">
                4. Group Facebook trường (tự lọc bỏ bài hỏi đáp)
              </h2>
              <span className="font-mono-px text-[11.5px] text-[var(--ink-muted)]">
                {getStatusFor('FB_GROUP')?.connected ? 'Đang hoạt động' : 'Chờ tiện ích'}
              </span>
            </div>
            <ol className="text-[13px] text-[var(--ink-muted)] list-decimal pl-5 space-y-0.5">
              <li>
                Trên Chrome hoặc Edge, gõ <code className="font-mono-px">chrome://extensions</code> trên thanh địa chỉ, bật mục <strong className="text-[var(--ink-outline)]">Developer mode</strong> ở góc phải.
              </li>
              <li>
                Bấm <strong className="text-[var(--ink-outline)]">Load unpacked</strong> và chọn thư mục <code className="font-mono-px">extension</code> vừa mở ra.
              </li>
              <li>
                Bấm vào biểu tượng tiện ích, nhập mã ghép nối{' '}
                <strong className="font-mono-px text-[var(--ink-outline)]">
                  {settings.extensionPairToken}
                </strong>{' '}
                — hệ thống tự giữ bài thông báo chính thức (kể cả từ nick cá nhân) và bỏ qua bài hỏi đáp.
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
            </div>
          </div>

          {/* Step 5: Public School Web + Optional Gemini */}
          <div className="p-3.5 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14.5px] font-bold">
                5. Trang tin trường &amp; Tóm tắt tài liệu nâng cao (miễn phí)
              </h2>
              <span className="font-mono-px text-[11.5px] text-[var(--ink-muted)]">
                {settings.hasGeminiApiKey ? 'Đã bật tóm tắt Gemini' : 'Đang tóm tắt cục bộ'}
              </span>
            </div>
            <p className="text-[13px] text-[var(--ink-muted)]">
              Tin từ trang chủ HCMUS và Phòng CTSV được lấy tự động không cần tài khoản. Nếu muốn tóm tắt mail dài hoặc file PDF/Word mượt hơn, bạn có thể tạo khóa miễn phí tại Google AI Studio rồi dán vào đây:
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

        {/* Column 2: Filters & Preferences */}
        <section className="px-panel p-4 md:p-5 lg:col-span-5 flex flex-col justify-between gap-3.5">
          <div className="flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--line-subtle)]">
              <h2 className="text-[18px] font-bold">Bộ lọc &amp; Thói quen dùng</h2>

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

            <div className="flex flex-col gap-1">
              <label className="text-[12.5px] font-semibold">MSSV (tùy chọn)</label>
              <input
                type="text"
                value={moodleUsername}
                onChange={(e) => setMoodleUsername(e.target.value)}
                placeholder="Ví dụ: 23120001"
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
              <label className="flex items-center justify-between cursor-pointer">
                <span>Hiển thị dữ liệu ví dụ để xem thử</span>
                <input
                  type="checkbox"
                  checked={settings.useDemoData}
                  onChange={(e) => void onToggleDemoData(e.target.checked)}
                />
              </label>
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
