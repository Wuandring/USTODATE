import React, { useState } from 'react';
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
  onOpenAuth: (channel: 'PORTAL' | 'OUTLOOK') => Promise<void>;
  onSyncAll: () => Promise<void>;
  onOpenUrl: (url: string) => void;
  onTestFitMoodle: () => Promise<{ ok: boolean; message: string }>;
  onRevealExtensionFolder: () => Promise<void>;
}

const FILTER_CATEGORIES: Array<[ItemCategory, string]> = [
  ['DRL', 'Điểm rèn luyện'],
  ['CHUYEN_DE', 'Chuyên đề'],
  ['HOC_PHI', 'Học phí & ĐKHP'],
  ['GIANG_VIEN', 'Giảng viên'],
  ['DEADLINE', 'Deadline'],
  ['LICH_THI', 'Lịch thi'],
  ['HOC_VU', 'Học vụ'],
];

export const SettingsNotebookView: React.FC<SettingsNotebookViewProps> = ({
  settings,
  syncStatus,
  onSaveSettings,
  onSaveSecrets,
  onToggleDemoData,
  onOpenAuth,
  onSyncAll,
  onOpenUrl,
  onTestFitMoodle,
  onRevealExtensionFolder,
}) => {
  const [preferredCampus, setPreferredCampus] = useState(settings.preferredCampus);
  const [geminiKey, setGeminiKey] = useState('');
  const [moodleToken, setMoodleToken] = useState('');
  const [moodleUsername, setMoodleUsername] = useState(
    settings.moodleUsername ?? '',
  );
  const [lecturerText, setLecturerText] = useState(
    settings.lecturerEmails.join('\n'),
  );
  const [fbGroupsText, setFbGroupsText] = useState(
    settings.pinnedFbGroups.join('\n'),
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
  const [moodleTestMsg, setMoodleTestMsg] = useState('');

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

  const handleSaveAll = async () => {
    const lecturerEmails = lecturerText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const pinnedFbGroups = fbGroupsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const keywords = filterKeywords
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const secretPayload: SecretUpdatePayload = {};
    if (geminiKey.trim()) secretPayload.geminiApiKey = geminiKey.trim();
    if (moodleToken.trim()) secretPayload.moodleToken = moodleToken.trim();

    if (Object.keys(secretPayload).length > 0) {
      await onSaveSecrets(secretPayload);
      setGeminiKey('');
      setMoodleToken('');
    }

    await onSaveSettings({
      preferredCampus,
      moodleUsername: moodleUsername.trim() || undefined,
      lecturerEmails,
      pinnedFbGroups,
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
    flashNotice('Đã lưu toàn bộ cấu hình và mã hóa an toàn các khóa.');
  };

  const handleSaveAndTestMoodle = async () => {
    if (moodleToken.trim()) {
      await onSaveSecrets({ moodleToken: moodleToken.trim() });
      setMoodleToken('');
    }
    setMoodleTestMsg('Đang kiểm tra kết nối tới FIT@HCMUS Moodle...');
    const res = await onTestFitMoodle();
    setMoodleTestMsg(res.ok ? `Thành công: ${res.message}` : `Chưa nối được: ${res.message}`);
  };

  return (
    <div className="flex flex-col gap-4">
      {statusNotice && (
        <div
          className="px-panel px-4 py-2.5 text-[13.5px] font-semibold"
          style={{ backgroundColor: 'var(--sticky-mint)' }}
        >
          {statusNotice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Column 1: Step-by-step Guide to Connect 5 Real Channels */}
        <section className="px-panel p-4 md:p-5 lg:col-span-7 flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--line-subtle)]">
            <div>
              <h1 className="text-[18px] font-bold">Hướng dẫn kết nối 5 kênh thật</h1>
              <p className="text-[12.5px] text-[var(--ink-muted)] mt-0.5">
                Làm theo từng bước dưới đây để app tự lấy dữ liệu thật (không cần phải rành kỹ thuật)
              </p>
            </div>
            <button
              type="button"
              onClick={() => void onSyncAll()}
              className="px-btn px-btn-primary text-[12.5px]"
            >
              Đồng bộ tất cả ngay
            </button>
          </div>

          {/* Step 1: FIT Moodle (via fit-hcmus-mcp) */}
          <div className="p-3.5 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14.5px] font-bold">
                1. FIT@HCMUS Moodle (Bài tập, Deadline môn CNTT)
              </h2>
              <span
                className="font-mono-px text-[11.5px] font-semibold px-2 py-0.5 rounded-[3px] border border-[var(--line-subtle)]"
                style={{
                  backgroundColor:
                    settings.hasMoodleToken || getStatusFor('FIT_MOODLE')?.connected
                      ? 'var(--sticky-mint)'
                      : 'var(--paper-cream)',
                }}
              >
                {settings.hasMoodleToken ? 'Đã có Token' : 'Chưa nối'}
              </span>
            </div>
            <ol className="text-[13px] text-[var(--ink-muted)] list-decimal pl-5 space-y-0.5">
              <li>
                Bấm nút bên dưới để mở trang <strong className="text-[var(--ink-outline)]">Khóa bảo mật</strong> trên FIT Moodle (đăng nhập bằng email trường).
              </li>
              <li>
                Ở dòng <strong className="text-[var(--ink-outline)]">Moodle mobile web service</strong>, bấm <em>Tái lập (Reset)</em> rồi copy chuỗi khóa 32 ký tự dán vào ô dưới đây.
              </li>
            </ol>
            <div className="flex flex-wrap gap-2 items-center pt-1">
              <input
                type="password"
                value={moodleToken}
                onChange={(e) => setMoodleToken(e.target.value)}
                placeholder={
                  settings.hasMoodleToken
                    ? '•••••••••••• (đã lưu — dán mới nếu muốn đổi)'
                    : 'Dán Security Key 32 ký tự vào đây...'
                }
                className="px-input flex-1 min-w-[210px]"
              />
              <button
                type="button"
                onClick={() =>
                  onOpenUrl('https://courses.fit.hcmus.edu.vn/user/managetoken.php')
                }
                className="px-btn text-[12.5px]"
              >
                Mở trang lấy khóa
              </button>
              <button
                type="button"
                onClick={() => void handleSaveAndTestMoodle()}
                className="px-btn px-btn-primary text-[12.5px]"
              >
                Lưu &amp; Kiểm tra
              </button>
            </div>
            {moodleTestMsg && (
              <p className="text-[12.5px] font-medium text-[var(--ink-outline)]">
                {moodleTestMsg}
              </p>
            )}
          </div>

          {/* Step 2 & 3: Outlook + Portal (2FA Interactive Login) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] flex flex-col justify-between gap-2">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[14.5px] font-bold">2. Outlook Sinh viên</h2>
                  <span className="font-mono-px text-[11px] text-[var(--ink-muted)]">
                    {getStatusFor('OUTLOOK')?.connected ? 'Đã nối' : 'Chưa nối'}
                  </span>
                </div>
                <p className="text-[13px] text-[var(--ink-muted)] mt-1">
                  Bấm nút dưới để mở cửa sổ đăng nhập <code className="font-mono-px">@student.hcmus.edu.vn</code> (hỗ trợ xác thực 2FA). Sau khi vào hộp thư đến, app tự đọc mail &amp; tệp đính kèm.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void onOpenAuth('OUTLOOK')}
                className="px-btn px-btn-primary text-[12.5px] self-start"
              >
                Đăng nhập Outlook (2FA)
              </button>
            </div>

            <div className="p-3.5 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] flex flex-col justify-between gap-2">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[14.5px] font-bold">3. Portal HCMUS</h2>
                  <span className="font-mono-px text-[11px] text-[var(--ink-muted)]">
                    {getStatusFor('HCMUS_PORTAL')?.connected ? 'Đã nối' : 'Chưa nối'}
                  </span>
                </div>
                <p className="text-[13px] text-[var(--ink-muted)] mt-1">
                  Đăng nhập Portal, mở lần lượt trang <strong>Thời khóa biểu</strong>, <strong>Lịch thi</strong> và <strong>Kết quả học tập</strong> — app tự kéo TKB, Lịch thi, Học phí &amp; GPA.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void onOpenAuth('PORTAL')}
                className="px-btn px-btn-primary text-[12.5px] self-start"
              >
                Đăng nhập Portal HCMUS
              </button>
            </div>
          </div>

          {/* Step 4: Facebook Groups Extension */}
          <div className="p-3.5 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14.5px] font-bold">
                4. Group &amp; Fanpage Facebook trường (qua Extension Chrome/Edge)
              </h2>
              <span className="font-mono-px text-[11.5px] text-[var(--ink-muted)]">
                Cổng 127.0.0.1:{syncStatus?.extensionPort ?? 47821}
              </span>
            </div>
            <ol className="text-[13px] text-[var(--ink-muted)] list-decimal pl-5 space-y-0.5">
              <li>
                Mở Chrome/Edge gõ <code className="font-mono-px">chrome://extensions</code> → bật <strong className="text-[var(--ink-outline)]">Developer mode</strong> → bấm <strong>Load unpacked</strong> và chọn thư mục <code className="font-mono-px">extension/</code>.
              </li>
              <li>
                Mở popup Extension trên trình duyệt, dán mã ghép nối{' '}
                <strong className="font-mono-px text-[var(--ink-outline)]">
                  {settings.extensionPairToken}
                </strong>{' '}
                và lướt Group trường — bài mới sẽ tự đổ về app.
              </li>
            </ol>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => void onRevealExtensionFolder()}
                className="px-btn text-[12.5px]"
              >
                Mở thư mục extension/
              </button>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(settings.extensionPairToken);
                  flashNotice('Đã sao chép mã ghép nối Extension.');
                }}
                className="px-btn text-[12.5px]"
              >
                Sao chép mã ghép nối
              </button>
            </div>
          </div>

          {/* Step 5: Public Web + Gemini Free AI */}
          <div className="p-3.5 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14.5px] font-bold">
                5. Web CTSV/FIT (tự động) &amp; AI Gemini Tóm tắt File (0đ)
              </h2>
              <span className="font-mono-px text-[11.5px] text-[var(--ink-muted)]">
                {settings.hasGeminiApiKey ? 'Đã có Gemini Key' : 'Đang dùng bộ lọc cục bộ'}
              </span>
            </div>
            <p className="text-[13px] text-[var(--ink-muted)]">
              Trang <code className="font-mono-px">ctsv.hcmus.edu.vn</code> và <code className="font-mono-px">fit.hcmus.edu.vn</code> được quét tự động không cần đăng nhập. Để AI tóm tắt thông minh PDF/Word/Email, lấy key miễn phí tại Google AI Studio rồi dán bên dưới:
            </p>
            <div className="flex flex-wrap gap-2 items-center">
              <input
                type="password"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder={
                  settings.hasGeminiApiKey
                    ? '•••••••••••• (đã lưu — dán mới nếu muốn đổi)'
                    : 'Dán Gemini API Key (AIza...) vào đây'
                }
                className="px-input flex-1 min-w-[210px]"
              />
              <button
                type="button"
                onClick={() => onOpenUrl('https://aistudio.google.com/apikey')}
                className="px-btn text-[12.5px]"
              >
                Lấy Key 0đ
              </button>
            </div>
          </div>
        </section>

        {/* Column 2: Filter Rules, Campus & Startup System */}
        <section className="px-panel p-4 md:p-5 lg:col-span-5 flex flex-col justify-between gap-3.5">
          <div className="flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--line-subtle)]">
              <h2 className="text-[18px] font-bold">Bộ lọc &amp; Hệ thống</h2>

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
                Nhóm thông báo ưu tiên giữ lại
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
                          ? 'var(--sticky-butter)'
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
                Email / miền Giảng viên ưu tiên (mỗi dòng 1 mục)
              </label>
              <textarea
                rows={3}
                value={lecturerText}
                onChange={(e) => setLecturerText(e.target.value)}
                className="px-input text-[13px]"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[12.5px] font-semibold">
                Group / Page Facebook theo dõi (mỗi dòng 1 tên)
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
              <label className="text-[12.5px] font-semibold">MSSV Moodle (tùy chọn)</label>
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
                <span>Khởi động ngầm cùng Windows (--hidden)</span>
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
                  Giờ im lặng ban đêm ({settings.quietHoursStart}–{settings.quietHoursEnd})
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
                <span>Hiển thị dữ liệu mẫu KHTN (tắt khi chỉ xem kênh thật)</span>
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
