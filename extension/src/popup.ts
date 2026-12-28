const tokenInput = document.getElementById('token-input') as HTMLInputElement;
const groupsInput = document.getElementById('groups-input') as HTMLTextAreaElement;
const saveBtn = document.getElementById('save-btn') as HTMLButtonElement;
const pingBtn = document.getElementById('ping-btn') as HTMLButtonElement;
const lamp = document.getElementById('status-lamp') as HTMLSpanElement;
const syncedCountEl = document.getElementById('synced-count') as HTMLElement;

const DEFAULT_GROUPS = [
  'Phòng Công tác Sinh viên ĐH KHTN',
  'Đoàn Thanh niên - Hội Sinh viên ĐH KHTN',
  'Thông tin Sinh viên ĐH Khoa học Tự nhiên',
  'Sinh viên KHTN - Thông báo Học vụ & ĐRL',
];

function checkConnection(): void {
  chrome.runtime.sendMessage({ type: 'PING_APP' }, (res) => {
    if (res?.ok) {
      lamp.textContent = 'Đã kết nối';
      lamp.className = 'lamp online';
    } else {
      lamp.textContent = res?.error === 'PAIR_REQUIRED' ? 'Cần mã ghép nối'
        : res?.error === 'INVALID_PAIR_TOKEN' ? 'Sai mã ghép nối' : 'App chưa bật';
      lamp.className = 'lamp offline';
    }
  });
}

chrome.storage.local.get(['token', 'pinnedGroups', 'syncedCount'], (res) => {
  tokenInput.value =
    typeof res.token === 'string' && !res.token.startsWith('ustodate-local-') ? res.token : '';
  const groups = Array.isArray(res.pinnedGroups)
    ? res.pinnedGroups
    : DEFAULT_GROUPS;
  groupsInput.value = groups.join('\n');
  syncedCountEl.textContent = String(
    typeof res.syncedCount === 'number' ? res.syncedCount : 0,
  );
  checkConnection();
});

saveBtn.addEventListener('click', () => {
  const token = tokenInput.value.trim();
  const pinnedGroups = groupsInput.value
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  chrome.storage.local.set({ token, pinnedGroups }, () => {
    saveBtn.textContent = 'Đã lưu!';
    setTimeout(() => {
      saveBtn.textContent = 'Lưu cấu hình';
    }, 1200);
    checkConnection();
  });
});

pingBtn.addEventListener('click', checkConnection);
