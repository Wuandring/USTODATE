import { describe, expect, it } from 'vitest';
import {
  parsePortalExamsHtml,
  parsePortalGradesHtml,
  parsePortalTimetableHtml,
} from '../../src/main/connectors/HcmusPortalAdapter';
import {
  parseCtsvAnnouncementsHtml,
  parseFitNewsHtml,
} from '../../src/main/connectors/HcmusWebFeedAdapter';

describe('HCMUS Portal & Web Feed Parsers', () => {
  it('parses CTSV and FIT announcements HTML cleanly', () => {
    const ctsvHtml = `
      <section>
        <article class="post">
          <h2 class="entry-title"><a href="/thong-bao-drl-hk1/">Thông báo đánh giá Điểm rèn luyện HK1 2026-2027</a></h2>
          <time class="entry-date">07/12/2026</time>
          <p class="excerpt">Sinh viên thực hiện đánh giá trên hệ thống hcmus.drl.vn.</p>
        </article>
      </section>
    `;
    const ctsvItems = parseCtsvAnnouncementsHtml(ctsvHtml);
    expect(ctsvItems).toHaveLength(1);
    expect(ctsvItems[0].sourceUrl).toBe('https://ctsv.hcmus.edu.vn/thong-bao-drl-hk1/');
    expect(ctsvItems[0].publishedAt).toContain('2026-12-07');

    const fitHtml = `
      <div class="news-list-item">
        <h3><a href="/vn/Default.aspx?tabid=36&id=99">Chuyên đề Khoa học dữ liệu & AI tại Cơ sở 2</a></h3>
        <p class="summary">Tổ chức tại Phòng E204 Linh Trung.</p>
      </div>
    `;
    const fitItems = parseFitNewsHtml(fitHtml);
    expect(fitItems).toHaveLength(1);
    expect(fitItems[0].title).toContain('Chuyên đề Khoa học dữ liệu');
  });

  it('parses Portal timetable, exam schedule, and grade tables accurately', () => {
    const timetableHtml = `
      <table>
        <tr><td>Mã HP</td><td>Tên môn</td><td>Thứ</td><td>Tiết</td><td>Phòng</td><td>Cơ sở</td><td>GV</td></tr>
        <tr><td>CSC10007</td><td>Hệ điều hành</td><td>Thứ 2</td><td>1-4</td><td>E204</td><td>Linh Trung</td><td>TS. Lê Minh Tuấn</td></tr>
        <tr><td>CSC13002</td><td>NM CNPM</td><td>Thứ 6</td><td>2-5</td><td>I42</td><td>227 Nguyễn Văn Cừ</td><td>TS. Phạm Minh Khôi</td></tr>
      </table>
    `;
    const classes = parsePortalTimetableHtml(timetableHtml);
    expect(classes).toHaveLength(2);
    expect(classes[0].campus).toBe('CS2');
    expect(classes[0].startTime).toBe('07:30');
    expect(classes[1].campus).toBe('CS1');

    const examHtml = `
      <table>
        <tr><td>CSC10008</td><td>Mạng máy tính</td><td>16/12/2026</td><td>07:30</td><td>F201</td><td>Cơ sở 2 Linh Trung</td><td>Cuối kỳ</td></tr>
      </table>
    `;
    const exams = parsePortalExamsHtml(examHtml);
    expect(exams).toHaveLength(1);
    expect(exams[0].examDate).toBe('2026-12-16');
    expect(exams[0].campus).toBe('CS2');

    const gradeHtml = `
      <table>
        <tr><td>HK1 2025-2026</td><td>CSC10001</td><td>Nhập môn lập trình</td><td>4</td><td>8.8</td></tr>
        <tr><td>HK1 2025-2026</td><td>BAA00011</td><td>Giáo dục thể chất 1</td><td>2</td><td>7.5</td></tr>
      </table>
    `;
    const grades = parsePortalGradesHtml(gradeHtml);
    expect(grades).toHaveLength(2);
    expect(grades[0].score4).toBe(4.0);
    expect(grades[1].excludedFromGpa).toBe(true);
  });
});
