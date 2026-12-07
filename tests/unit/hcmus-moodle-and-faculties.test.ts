import { describe, expect, it } from 'vitest';
import {
  HcmusMoodleAdapter,
  parseMoodleIcsCalendar,
} from '../../src/main/connectors/HcmusMoodleAdapter';
import { parseHcmusMainNewsHtml } from '../../src/main/connectors/HcmusWebFeedAdapter';
import { extractScheduleOverride } from '../../src/main/pipeline/ScheduleOverrideExtractor';
import {
  SAIL_CURSOR_DEFAULT,
  SAIL_CURSOR_POINTER,
} from '../../src/renderer/lib/sailCursor';
import type { WeeklyClassSession } from '../../src/shared/types';

describe('General HCMUS Moodle, Cross-Faculty Parsing & Sail Cursor', () => {
  it('connects and syncs assignments, events, and notifications from courses.hcmus.edu.vn', async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('core_webservice_get_site_info')) {
        return new Response(
          JSON.stringify({
            sitename: 'Moodle ĐH KHTN',
            fullname: 'Nguyễn Văn A',
            userid: 42,
          }),
          { status: 200 },
        );
      }
      if (url.includes('mod_assign_get_assignments')) {
        return new Response(
          JSON.stringify({
            courses: [
              {
                id: 10,
                shortname: 'PHY00004',
                fullname: 'Vật lý đại cương 2',
                assignments: [
                  {
                    id: 101,
                    cmid: 555,
                    name: 'Nộp báo cáo Thí nghiệm Quang học',
                    intro: '<p>Nộp file <b>PDF</b> trước 23:55</p>',
                    duedate: 1797267300,
                    timemodified: 1796600000,
                  },
                ],
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes('core_calendar_get_action_events_by_timesort')) {
        return new Response(
          JSON.stringify({
            events: [
              {
                id: 202,
                name: 'Quiz Chương 4',
                timesort: 1797300000,
                course: { shortname: 'CHE00002' },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes('message_popup_get_popup_notifications')) {
        return new Response(
          JSON.stringify({
            notifications: [
              {
                id: 303,
                subject: 'Thông báo chấm điểm Lab',
                smallmessage: 'Đã có điểm Lab 2',
                timecreated: 1796610000,
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 404 });
    };

    const adapter = new HcmusMoodleAdapter(
      () => ({ baseUrl: 'https://courses.hcmus.edu.vn/', token: 'abc123' }),
      mockFetch,
    );
    expect(adapter.isConfigured()).toBe(true);

    const status = await adapter.testConnection();
    expect(status.ok).toBe(true);
    expect(status.message).toContain('Moodle ĐH KHTN');
    expect(status.message).toContain('Nguyễn Văn A');

    const syncOut = await adapter.sync();
    expect(syncOut.items).toHaveLength(3);
    expect(syncOut.items[0].source).toBe('HCMUS_MOODLE');
    expect(syncOut.items[0].courseCode).toBe('PHY00004');
    expect(syncOut.items[0].sourceUrl).toBe(
      'https://courses.hcmus.edu.vn/mod/assign/view.php?id=555',
    );
    expect(syncOut.items[1].courseCode).toBe('CHE00002');
    expect(syncOut.items[2].title).toContain('Thông báo chấm điểm Lab');
  });

  it('reports invalid Moodle token errors cleanly on testConnection', async () => {
    const adapter = new HcmusMoodleAdapter(
      () => ({ token: 'bad-token' }),
      async () =>
        new Response(
          JSON.stringify({ exception: 'moodle_exception', message: 'Invalid token' }),
          { status: 200 },
        ),
    );
    const res = await adapter.testConnection();
    expect(res.ok).toBe(false);
    expect(res.message).toContain('Invalid token');
  });

  it('parses hcmus.edu.vn homepage news cleanly', () => {
    const html = `
      <article class="post">
        <h2><a href="/thong-bao-hoc-bong-khtn-2026/">Thông báo xét học bổng khuyến khích học tập HK1 toàn trường</a></h2>
        <time class="post-date">07/12/2026</time>
        <p class="excerpt">Áp dụng cho sinh viên tất cả các khoa ĐH KHTN.</p>
      </article>
    `;
    const items = parseHcmusMainNewsHtml(html);
    expect(items).toHaveLength(1);
    expect(items[0].sourceUrl).toBe(
      'https://hcmus.edu.vn/thong-bao-hoc-bong-khtn-2026/',
    );
    expect(items[0].publishedAt).toContain('2026-12-07');
  });

  it('matches cross-faculty course codes (CHE, PHY, MTH, BIO) for room change overrides', () => {
    const classes: WeeklyClassSession[] = [
      {
        id: 'cls-che',
        courseCode: 'CHE00002',
        courseName: 'Hóa đại cương 2',
        dayOfWeek: 4,
        startPeriod: 6,
        endPeriod: 9,
        startTime: '12:30',
        endTime: '16:00',
        room: 'E302',
        campus: 'CS2',
        semester: 'HK1 2026-2027',
      },
    ];

    const override = extractScheduleOverride(
      {
        id: 'item-che-ovr',
        title: '[CHE00002] Đổi phòng học sang phòng B203 ngày 10/12/2026',
        rawContent: 'Chuyển sang phòng B203 cơ sở 1 (227 Nguyễn Văn Cừ).',
        publishedAt: '2026-12-07T08:00:00+07:00',
        campus: 'CS1',
      },
      classes,
    );

    expect(override).not.toBeNull();
    expect(override?.courseCode).toBe('CHE00002');
    expect(override?.overrideType).toBe('ROOM_CHANGE');
    expect(override?.newRoom).toBe('B203');
  });

  it('generates valid SVG data-URI cursors with hotspot aligned to the sail peak', () => {
    expect(SAIL_CURSOR_DEFAULT).toMatch(/^url\("data:image\/svg\+xml,/);
    expect(SAIL_CURSOR_DEFAULT).toContain('6 1, auto');
    expect(SAIL_CURSOR_POINTER).toContain('6 1, pointer');
    expect(SAIL_CURSOR_DEFAULT).toContain('%231D3668');
    expect(SAIL_CURSOR_POINTER).toContain('%23E11D48');
  });

  it('parses Moodle .ics calendar exports with folded lines even when REST tokens are unavailable', async () => {
    const sampleIcs = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:12345@courses.hcmus.edu.vn',
      'SUMMARY:[MTH00030] Nộp bài tập Chuỗi số',
      'DESCRIPTION:Nộp file PDF\\, hạn chót trước',
      '  23:55 hôm nay',
      'CATEGORIES:MTH00030',
      'DTSTART:20261209T165500Z',
      'DTEND:20261209T165500Z',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const parsed = parseMoodleIcsCalendar(sampleIcs);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].courseCode).toBe('MTH00030');
    expect(parsed[0].deadlineAt).toBe('2026-12-09T16:55:00.000Z');
    expect(parsed[0].rawContent).toContain('hạn chót trước 23:55');

    const adapter = new HcmusMoodleAdapter(
      () => ({ icsUrl: 'https://courses.hcmus.edu.vn/calendar/export_execute.php' }),
      async () => new Response(sampleIcs, { status: 200 }),
    );
    expect(adapter.isConfigured()).toBe(true);
    const check = await adapter.testConnection();
    expect(check.ok).toBe(true);
    expect(check.message).toContain('1 sự kiện');

    const syncOut = await adapter.sync();
    expect(syncOut.items).toHaveLength(1);
    expect(syncOut.items[0].source).toBe('HCMUS_MOODLE');
  });
});
