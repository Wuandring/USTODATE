const PILL_CSS =
  'position:fixed;bottom:18px;right:18px;z-index:999999;padding:9px 14px;border:2px solid #1d3668;border-radius:6px;background:#fef0b8;color:#1b2d52;font-weight:700;font-size:13px;cursor:pointer;box-shadow:3px 3px 0 #cfc2ae;font-family:Segoe UI,sans-serif;';

function readMoodleSesskey(): string {
  const input = document.querySelector<HTMLInputElement>('input[name="sesskey"]');
  if (input?.value) return input.value;
  const link = document.querySelector<HTMLAnchorElement>('a[href*="sesskey="]');
  const m = link?.href.match(/[?&]sesskey=([A-Za-z0-9_-]+)/);
  return m?.[1] ?? '';
}

function injectPortalSyncPill(): void {
  if (document.getElementById('ustodate-portal-pill')) return;
  const host = window.location.hostname.toLowerCase();
  const isPortal = host.includes('portal.hcmus') || host.includes('student.hcmus');
  const isMoodle = host.startsWith('courses.') && host.includes('hcmus.edu.vn');
  if (!isPortal && !isMoodle) return;

  const pill = document.createElement('button');
  pill.id = 'ustodate-portal-pill';
  const defaultLabel = isMoodle
    ? 'Đồng bộ Deadline Moodle về USTODATE'
    : 'Đồng bộ Lịch & GPA về USTODATE';
  pill.textContent = defaultLabel;
  pill.style.cssText = PILL_CSS;

  pill.addEventListener('click', async () => {
    pill.textContent = 'Đang gửi về USTODATE...';
    if (isPortal) {
      chrome.runtime.sendMessage(
        {
          type: 'PUSH_PORTAL_SNAPSHOT',
          payload: {
            kind: 'AUTO',
            html: document.documentElement.outerHTML,
          },
        },
        (res) => {
          pill.textContent = res?.ok
            ? `Đã đồng bộ (${res.data?.imported ?? 0} mục)!`
            : 'Mở app USTODATE trước nhé';
          setTimeout(() => {
            pill.textContent = defaultLabel;
          }, 3000);
        },
      );
      return;
    }

    // Moodle page: fetch logged-in upcoming calendar events using page sesskey
    try {
      const sesskey = readMoodleSesskey();
      if (!sesskey) {
        pill.textContent = 'Hãy đăng nhập Moodle trước';
        setTimeout(() => {
          pill.textContent = defaultLabel;
        }, 3000);
        return;
      }
      const nowSec = Math.floor(Date.now() / 1000);
      const ajaxRes = await fetch(
        `/lib/ajax/service.php?sesskey=${encodeURIComponent(sesskey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify([
            {
              index: 0,
              methodname: 'core_calendar_get_action_events_by_timesort',
              args: {
                timesortfrom: nowSec - 7 * 86400,
                timesortto: nowSec + 60 * 86400,
                limitnum: 40,
              },
            },
            {
              index: 1,
              methodname: 'core_calendar_get_calendar_upcoming_view',
              args: { courseid: 1, categoryid: 0 },
            },
          ]),
        },
      );
      const arr = (await ajaxRes.json()) as Array<{
        error?: boolean;
        data?: { events?: Array<Record<string, unknown>> };
      }>;
      const rawEvents: Array<{
        id: string | number;
        name: string;
        description?: string;
        timesort?: number;
        timestart?: number;
        timeduration?: number;
        eventtype?: string;
        url?: string;
        courseShortname?: string;
      }> = [];
      for (const block of arr) {
        if (block?.error === false && Array.isArray(block.data?.events)) {
          for (const ev of block.data.events) {
            const course = ev.course as { shortname?: string } | undefined;
            const action = ev.action as { url?: string } | undefined;
            const resolvedUrl = (action && action.url) || ev.viewurl || ev.url;
            rawEvents.push({
              id: (ev.id as string | number) ?? String(rawEvents.length),
              name: String(ev.name ?? ''),
              description: ev.description ? String(ev.description) : undefined,
              timesort: typeof ev.timesort === 'number' ? ev.timesort : undefined,
              timestart: typeof ev.timestart === 'number' ? ev.timestart : undefined,
              timeduration:
                typeof ev.timeduration === 'number' ? ev.timeduration : undefined,
              eventtype: ev.eventtype ? String(ev.eventtype) : undefined,
              url: resolvedUrl ? String(resolvedUrl) : undefined,
              courseShortname: course?.shortname,
            });
          }
        }
      }

      chrome.runtime.sendMessage(
        {
          type: 'PUSH_MOODLE_EVENTS',
          payload: {
            baseUrl: window.location.origin,
            source: host.includes('fit.hcmus') ? 'FIT_MOODLE' : 'HCMUS_MOODLE',
            events: rawEvents,
          },
        },
        (res) => {
          pill.textContent = res?.ok
            ? `Đã đồng bộ (${res.data?.imported ?? 0} hạn nộp)!`
            : 'Mở app USTODATE trước nhé';
          setTimeout(() => {
            pill.textContent = defaultLabel;
          }, 3000);
        },
      );
    } catch {
      pill.textContent = 'Không đọc được lịch Moodle';
      setTimeout(() => {
        pill.textContent = defaultLabel;
      }, 3000);
    }
  });

  document.body.appendChild(pill);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', injectPortalSyncPill);
} else {
  injectPortalSyncPill();
}
