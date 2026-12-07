import React, { useState } from 'react';
import { Copy, KeyRound, RefreshCw, ShieldCheck, Sliders } from 'lucide-react';
import type {
  AppSettings,
  ItemCategory,
  SyncStatusOverview,
} from '../../shared/types';
import type { SecretUpdatePayload } from '../../shared/preload-api';

interface SettingsNotebookViewProps {
  settings: AppSettings;
  syncStatus: SyncStatusOverview | null;
  onSaveSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onSaveSecrets: (payload: SecretUpdatePayload) => Promise<void>;
  onToggleDemoData: (enabled: boolean) => Promise<void>;
  onOpenAuth: (channel: 'PORTAL' | 'OUTLOOK') => Promise<void>;
  onSyncAll: () => Promise<void>;
}

export const SettingsNotebookView: React.FC<SettingsNotebookViewProps> = ({
  settings,
  syncStatus,
  onSaveSettings,
  onSaveSecrets,
  onToggleDemoData,
  onOpenAuth,
  onSyncAll,
}) => {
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
  const [filterKeywords, setFilterKeywords] = useState('điểm rèn luyện, chuyên đề, đổi phòng');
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

  const handleSaveFiltersAndRules = async () => {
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

    await onSaveSettings({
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
    flashNotice('Đã lưu bộ lọc & danh sách giảng viên!');
  };

  return (
    <div className="flex flex-col gap-4">
      {savedNotice && (
        <div
          className="cel-card px-4 py-2.5 font-extrabold text-sm"
          style={{ backgroundColor: 'var(--sticky-mint)' }}
        >
          ✅ {savedNotice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Channel Connections Card */}
        <div className="cel-card p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-extrabold flex items-center gap-2">
              <ShieldCheck className="w-5 h-5" /> 5 Kênh dữ liệu HCMUS
            </h2>
            <button
              type="button"
              onClick={() => void onSyncAll()}
              className="cel-btn px-3 py-1 text-xs font-extrabold inline-flex items-center gap-1"
              style={{ backgroundColor: 'var(--sticky-butter)' }}
            >
              <RefreshCw className="w-3.5 h-3.5" /> Quét lại ngay
            </button>
          </div>

          <div className="flex flex-col gap-2">
            {(syncStatus?.connectors ?? []).map((c) => (
              <div
                key={c.source}
                className="p-2.5 rounded-xl border-2 border-[var(--ink-outline)] flex items-center justify-between gap-2 text-xs"
                style={{ backgroundColor: 'var(--paper-soft)' }}
              >
                <div>
                  <p className="font-extrabold">{c.label}</p>
                  <p className="opacity-75 font-semibold">
                    {c.lastError
                      ? c.lastError
                      : c.connected
                        ? `Đang kết nối • Đồng bộ ${c.itemsSyncedLastRun} mục`
                        : 'Sẵn sàng ghép nối'}
                  </p>
                </div>
                <span
                  className="px-2 py-0.5 rounded-full border border-[var(--ink-outline)] font-extrabold"
                  style={{
                    backgroundColor: c.connected
                      ? 'var(--sticky-mint)'
                      : 'var(--sticky-peach)',
                  }}
                >
                  {c.connected ? 'Đã nối' : 'Chờ nối'}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => void onOpenAuth('OUTLOOK')}
              className="cel-btn px-3 py-2 text-xs font-extrabold"
              style={{ backgroundColor: 'var(--sticky-sky)' }}
            >
              📧 Đăng nhập Outlook (2FA)
            </button>
            <button
              type="button"
              onClick={() => void onOpenAuth('PORTAL')}
              className="cel-btn px-3 py-2 text-xs font-extrabold"
              style={{ backgroundColor: 'var(--sticky-mint)' }}
            >
              🎓 Đăng nhập Portal HCMUS
            </button>
          </div>

          {/* Extension Pairing Box */}
          <div
            className="p-3 rounded-xl border-2 border-[var(--ink-outline)] text-xs flex flex-col gap-1.5"
            style={{ backgroundColor: 'var(--sticky-lavender)' }}
          >
            <p className="font-extrabold">
              🧩 Ghép nối Extension Group FB (Cổng 127.0.0.1:{syncStatus?.extensionPort ?? 47821})
            </p>
            <div className="flex items-center gap-2">
              <code className="px-2 py-1 rounded bg-[var(--paper-cream)] border border-[var(--ink-outline)] font-bold">
                {settings.extensionPairToken}
              </code>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(settings.extensionPairToken);
                  flashNotice('Đã chép mã ghép nối Extension!');
                }}
                className="cel-btn px-2 py-1 text-[11px] font-extrabold inline-flex items-center gap-1"
                style={{ backgroundColor: 'var(--paper-cream)' }}
              >
                <Copy className="w-3 h-3" /> Chép mã
              </button>
            </div>
            <p className="opacity-85 font-semibold">
              Nạp thư mục <code>extension/</code> vào Chrome/Edge (Developer mode → Load unpacked) để tự đẩy bài Group kín về bàn học.
            </p>
          </div>
        </div>

        {/* Secrets & AI Free Tier */}
        <div className="cel-card p-5 flex flex-col gap-3">
          <h2 className="font-display text-xl font-extrabold flex items-center gap-2">
            <KeyRound className="w-5 h-5" /> AI Tóm tắt 0đ & FIT Moodle MCP
          </h2>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-extrabold">
              Google Gemini API Key miễn phí ({settings.hasGeminiApiKey ? '✅ Đã lưu an toàn' : 'Chưa nhập — đang dùng bộ phân tích cục bộ'})
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder="Dán key AIza... từ aistudio.google.com"
                className="flex-1 px-3 py-2 rounded-xl border-2 border-[var(--ink-outline)] text-xs font-bold bg-[var(--paper-soft)]"
              />
              <button
                type="button"
                onClick={async () => {
                  await onSaveSecrets({ geminiApiKey: geminiKey });
                  setGeminiKey('');
                  flashNotice('Đã mã hóa & lưu Gemini Key bằng DPAPI!');
                }}
                className="cel-btn px-3 py-2 text-xs font-extrabold"
                style={{ backgroundColor: 'var(--sticky-butter)' }}
              >
                Lưu Key
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-extrabold">
              FIT@HCMUS Moodle Security Key (<code>wstoken</code> tại <code>courses.fit.hcmus.edu.vn/user/managetoken.php</code>)
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                value={moodleToken}
                onChange={(e) => setMoodleToken(e.target.value)}
                placeholder={
                  settings.hasMoodleToken
                    ? '•••••••• (đã lưu token FIT Moodle)'
                    : 'Dán token 32 ký tự để fit-hcmus-mcp đồng bộ'
                }
                className="flex-1 px-3 py-2 rounded-xl border-2 border-[var(--ink-outline)] text-xs font-bold bg-[var(--paper-soft)]"
              />
              <button
                type="button"
                onClick={async () => {
                  await onSaveSecrets({ moodleToken });
                  setMoodleToken('');
                  flashNotice('Đã lưu token FIT Moodle cho fit-hcmus-mcp!');
                }}
                className="cel-btn px-3 py-2 text-xs font-extrabold"
                style={{ backgroundColor: 'var(--sticky-mint)' }}
              >
                Lưu Token
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-extrabold">MSSV / Username Moodle (tùy chọn)</label>
            <input
              type="text"
              value={moodleUsername}
              onChange={(e) => setMoodleUsername(e.target.value)}
              placeholder="Ví dụ: 23120001"
              className="px-3 py-2 rounded-xl border-2 border-[var(--ink-outline)] text-xs font-bold bg-[var(--paper-soft)]"
            />
          </div>

          {/* Startup, Quiet Hours & Demo Data */}
          <div className="pt-2 border-t-2 border-dashed border-[var(--desk-mat-stitch)] flex flex-col gap-2 text-xs font-bold">
            <label className="flex items-center justify-between cursor-pointer">
              <span>🚀 Khởi động ngầm cùng Windows (--hidden, 0 MB giao diện)</span>
              <input
                type="checkbox"
                checked={settings.openAtStartup}
                onChange={(e) =>
                  void onSaveSettings({ openAtStartup: e.target.checked })
                }
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>🌙 Bật giờ im lặng ban đêm ({settings.quietHoursStart}–{settings.quietHoursEnd})</span>
              <input
                type="checkbox"
                checked={settings.quietHoursEnabled}
                onChange={(e) =>
                  void onSaveSettings({ quietHoursEnabled: e.target.checked })
                }
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>🧪 Hiện dữ liệu mẫu HCMUS (bỏ tick khi chỉ muốn xem dữ liệu thật)</span>
              <input
                type="checkbox"
                checked={settings.useDemoData}
                onChange={(e) => void onToggleDemoData(e.target.checked)}
              />
            </label>
          </div>
        </div>
      </div>

      {/* Specification Filter Rules Builder */}
      <div className="cel-card p-5 flex flex-col gap-3">
        <h2 className="font-display text-xl font-extrabold flex items-center gap-2">
          <Sliders className="w-5 h-5" /> Bộ lọc thông minh tùy chỉnh (Specification Rules)
        </h2>

        <div className="flex flex-wrap gap-2">
          {(
            [
              ['DRL', '⭐ Điểm rèn luyện'],
              ['CHUYEN_DE', '🎤 Chuyên đề'],
              ['GIANG_VIEN', '👩‍🏫 Giảng viên'],
              ['DEADLINE', '⏰ Deadline'],
              ['LICH_THI', '📝 Lịch thi'],
              ['HOC_VU', '🏛️ Học vụ'],
            ] as Array<[ItemCategory, string]>
          ).map(([cat, label]) => {
            const active = selectedCats.includes(cat);
            return (
              <button
                key={cat}
                type="button"
                onClick={() => toggleCategory(cat)}
                className="cel-btn px-3 py-1 text-xs font-extrabold"
                style={{
                  backgroundColor: active ? 'var(--sticky-butter)' : 'var(--paper-soft)',
                }}
              >
                {active ? '✓ ' : ''}
                {label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-extrabold">
              Email / Tên miền Giảng viên & Phòng ban ưu tiên (mỗi dòng 1 mục)
            </label>
            <textarea
              rows={4}
              value={lecturerText}
              onChange={(e) => setLecturerText(e.target.value)}
              className="p-2.5 rounded-xl border-2 border-[var(--ink-outline)] text-xs font-semibold bg-[var(--paper-soft)]"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-extrabold">
              Tên các Group / Page Facebook trường theo dõi (mỗi dòng 1 tên)
            </label>
            <textarea
              rows={4}
              value={fbGroupsText}
              onChange={(e) => setFbGroupsText(e.target.value)}
              className="p-2.5 rounded-xl border-2 border-[var(--ink-outline)] text-xs font-semibold bg-[var(--paper-soft)]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[240px] flex flex-col gap-1">
            <label className="text-xs font-extrabold">Từ khóa quan tâm thêm (cách nhau bằng dấu phẩy)</label>
            <input
              type="text"
              value={filterKeywords}
              onChange={(e) => setFilterKeywords(e.target.value)}
              className="px-3 py-2 rounded-xl border-2 border-[var(--ink-outline)] text-xs font-bold bg-[var(--paper-soft)]"
            />
          </div>
          <button
            type="button"
            onClick={() => void handleSaveFiltersAndRules()}
            className="cel-btn px-4 py-2 text-xs font-extrabold"
            style={{ backgroundColor: 'var(--sticky-mint)' }}
          >
            💾 Lưu bộ lọc & Nhóm FB
          </button>
        </div>
      </div>
    </div>
  );
};
