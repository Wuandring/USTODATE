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
}

const FILTER_CATEGORIES: Array<[ItemCategory, string]> = [
  ['DRL', 'Điểm rèn luyện'],
  ['CHUYEN_DE', 'Chuyên đề'],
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
    'điểm rèn luyện, chuyên đề, đổi phòng',
  );
  const [selectedCats, setSelectedCats] = useState<ItemCategory[]>([
    'DRL',
    'CHUYEN_DE',
    'DEADLINE',
    'LICH_THI',
    'GIANG_VIEN',
  ]);
  const [savedNotice, setSavedNotice] = useState('');

  const flashNotice = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(''), 2500);
  };

  const toggleCategory = (cat: ItemCategory) => {
    setSelectedCats((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    );
  };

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

  return (
    <div className="flex flex-col gap-4">
      {savedNotice && (
        <div
          className="px-panel px-4 py-2.5 text-[13.5px] font-semibold"
          style={{ backgroundColor: 'var(--sticky-mint)' }}
        >
          {savedNotice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Panel 1: 5 Data Channels & Auth */}
        <section className="px-panel p-4 md:p-5 flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--line-subtle)]">
            <h1 className="text-[18px] font-bold">Kết nối 5 kênh HCMUS</h1>

            {/* Grouped Auth & Sync Actions */}
            <div className="px-segment-group">
              <button
                type="button"
                onClick={() => void onOpenAuth('OUTLOOK')}
                className="px-segment-btn"
              >
                Outlook
              </button>
              <button
                type="button"
                onClick={() => void onOpenAuth('PORTAL')}
                className="px-segment-btn"
              >
                Portal
              </button>
              <button
                type="button"
                onClick={() => void onSyncAll()}
                className="px-segment-btn is-active"
              >
                Quét lại
              </button>
            </div>
          </div>

          <div className="divide-y divide-[var(--line-subtle)] border border-[var(--line-subtle)] rounded-[4px] bg-[var(--paper-soft)]">
            {(syncStatus?.connectors ?? []).map((c) => (
              <div
                key={c.source}
                className="px-3 py-2.5 flex items-center justify-between gap-3 text-[13px]"
              >
                <div>
                  <p className="font-semibold">{c.label}</p>
                  <p className="text-[12px] text-[var(--ink-muted)]">
                    {c.lastError
                      ? c.lastError
                      : c.connected
                        ? `Đang kết nối · ${c.itemsSyncedLastRun} mục`
                        : 'Chưa kết nối'}
                  </p>
                </div>
                <span
                  className="font-mono-px text-[11.5px] font-semibold px-2 py-0.5 rounded-[3px] border border-[var(--line-subtle)]"
                  style={{
                    backgroundColor: c.connected
                      ? 'var(--sticky-mint)'
                      : 'var(--paper-cream)',
                  }}
                >
                  {c.connected ? 'Đã nối' : 'Chờ nối'}
                </span>
              </div>
            ))}
          </div>

          {/* Extension Pairing Info */}
          <div className="p-3 rounded-[4px] border border-[var(--line-subtle)] bg-[var(--paper-soft)] text-[13px] flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">
                Cầu nối Extension Chrome/Edge (127.0.0.1:{syncStatus?.extensionPort ?? 47821})
              </span>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(settings.extensionPairToken);
                  flashNotice('Đã sao chép mã ghép nối Extension.');
                }}
                className="text-[12.5px] font-semibold underline underline-offset-2 cursor-pointer bg-transparent border-0 p-0 text-[var(--ink-outline)]"
              >
                Sao chép mã
              </button>
            </div>
            <p className="font-mono-px text-[12.5px] text-[var(--ink-muted)]">
              Token: <strong className="text-[var(--ink-outline)]">{settings.extensionPairToken}</strong>
            </p>
            <p className="text-[12.5px] text-[var(--ink-muted)]">
              Nạp thư mục <code className="font-mono-px">extension/</code> (Load unpacked) để tự đẩy bài từ Group Facebook kín và Portal về bàn học.
            </p>
          </div>

          {/* AI & Moodle Tokens */}
          <div className="flex flex-col gap-2.5 pt-1">
            <div className="flex flex-col gap-1">
              <label className="text-[12.5px] font-semibold">
                Google Gemini API Key miễn phí ({settings.hasGeminiApiKey ? 'Đã lưu' : 'Đang dùng bộ lọc cục bộ'})
              </label>
              <input
                type="password"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder="Dán key AIza... từ aistudio.google.com"
                className="px-input"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1">
                <label className="text-[12.5px] font-semibold">
                  FIT Moodle Token (wstoken)
                </label>
                <input
                  type="password"
                  value={moodleToken}
                  onChange={(e) => setMoodleToken(e.target.value)}
                  placeholder={
                    settings.hasMoodleToken ? '•••••••• (đã lưu)' : 'Token 32 ký tự'
                  }
                  className="px-input"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[12.5px] font-semibold">
                  MSSV Moodle (tùy chọn)
                </label>
                <input
                  type="text"
                  value={moodleUsername}
                  onChange={(e) => setMoodleUsername(e.target.value)}
                  placeholder="Ví dụ: 23120001"
                  className="px-input"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Panel 2: Filters, Campus Preference & System Behavior */}
        <section className="px-panel p-4 md:p-5 flex flex-col justify-between gap-3.5">
          <div className="flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--line-subtle)]">
              <h2 className="text-[18px] font-bold">Bộ lọc & Hệ thống</h2>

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

            {/* Category Specification Group */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-semibold">
                Nhóm thông báo tự động giữ lại
              </span>
              <div className="px-segment-group flex-wrap self-start">
                {FILTER_CATEGORIES.map(([cat, label]) => {
                  const active = selectedCats.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleCategory(cat)}
                      className={`px-segment-btn ${active ? 'is-active' : ''}`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[12.5px] font-semibold">
                  Email / miền Giảng viên ưu tiên
                </label>
                <textarea
                  rows={4}
                  value={lecturerText}
                  onChange={(e) => setLecturerText(e.target.value)}
                  className="px-input text-[13px]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[12.5px] font-semibold">
                  Group / Page Facebook theo dõi
                </label>
                <textarea
                  rows={4}
                  value={fbGroupsText}
                  onChange={(e) => setFbGroupsText(e.target.value)}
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

            {/* System Checkboxes */}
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
                <span>Hiển thị dữ liệu mẫu HCMUS</span>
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
