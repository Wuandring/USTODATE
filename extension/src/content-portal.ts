function injectPortalSyncPill(): void {
  if (document.getElementById('ustodate-portal-pill')) return;
  const host = window.location.hostname.toLowerCase();
  if (!host.includes('portal.hcmus') && !host.includes('student.hcmus')) return;

  const pill = document.createElement('button');
  pill.id = 'ustodate-portal-pill';
  pill.textContent = '🌱 Đồng bộ Lịch & GPA về USTODATE';
  pill.style.cssText =
    'position:fixed;bottom:18px;right:18px;z-index:999999;padding:10px 14px;border:2px solid #243238;border-radius:14px;background:#a8e6cf;color:#243238;font-weight:800;font-size:13px;cursor:pointer;box-shadow:0 4px 0 #243238;font-family:Segoe UI,sans-serif;';

  pill.addEventListener('click', () => {
    pill.textContent = '⏳ Đang gửi về USTODATE...';
    chrome.runtime.sendMessage(
      {
        type: 'PUSH_PORTAL_SNAPSHOT',
        payload: {
          kind: 'AUTO',
          html: document.documentElement.outerHTML,
        },
      },
      (res) => {
        if (res?.ok) {
          pill.textContent = `✅ Đã đồng bộ (${res.data?.imported ?? 0} mục)!`;
        } else {
          pill.textContent = '⚠️ Mở app USTODATE trước nhé';
        }
        setTimeout(() => {
          pill.textContent = '🌱 Đồng bộ Lịch & GPA về USTODATE';
        }, 3000);
      },
    );
  });

  document.body.appendChild(pill);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', injectPortalSyncPill);
} else {
  injectPortalSyncPill();
}
