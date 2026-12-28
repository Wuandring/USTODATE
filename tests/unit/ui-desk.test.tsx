// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { sourceCheck } from '../../src/renderer/components/SettingsChecklist';
import { getBridge } from '../../src/renderer/lib/bridge';
import { App } from '../../src/renderer/App';

describe('USTODATE Pixel Study Desk UI', () => {
  it('renders pixel brand logo & wordmark, custom sail cursor, Night Lamp toggle, and cross-faculty Settings', async () => {
    const { container } = render(<App />);

    await waitFor(() => {
      expect(screen.getByText('USTODATE')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Lịch' })).toBeInTheDocument();
    });

    // Verify custom SVG emblem + wordmark + custom sail cursor attribute
    expect(container.querySelector('svg.px-logo-mark')).toBeInTheDocument();
    expect(container.querySelector('svg.px-wordmark')).toBeInTheDocument();
    expect(
      container.querySelector('[data-cursor="sail"]'),
    ).toBeInTheDocument();

    // Toggle Pixel Desk Lamp
    const lampBtn = screen.getByRole('button', {
      name: /Chuyển chế độ Nắng sớm hoặc Đèn bàn đêm/i,
    });
    fireEvent.click(lampBtn);
    await waitFor(() => {
      expect(screen.getByText('Đèn đêm')).toBeInTheDocument();
    });

    // Switch to Academic tab (Học vụ) & test semester GPA + adding manual course
    fireEvent.click(screen.getByRole('button', { name: 'Học vụ' }));
    await waitFor(() => {
      expect(screen.getByText(/Tổng kết Điểm/i)).toBeInTheDocument();
      expect(screen.getByText(/Thời khóa biểu tuần/i)).toBeInTheDocument();
      expect(screen.getByText(/Theo từng học kỳ/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '+ Thêm môn' }));
    fireEvent.change(screen.getByPlaceholderText('Mã HP'), {
      target: { value: 'CSC13002' },
    });
    fireEvent.change(screen.getByPlaceholderText('Tên môn học...'), {
      target: { value: 'Nhập môn công nghệ phần mềm' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu môn' }));
    await waitFor(() => {
      expect(
        screen.getByText('Nhập môn công nghệ phần mềm'),
      ).toBeInTheDocument();
    });

    // Switch back to Calendar tab & test manual task creation
    fireEvent.click(screen.getByRole('button', { name: 'Lịch' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '+ Thêm việc' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: '+ Thêm việc' }));
    fireEvent.change(
      screen.getByPlaceholderText('Tên bài tập, lịch hẹn hoặc việc cần làm...'),
      { target: { value: 'Nộp slide báo cáo nhóm' } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Lưu lên lịch' }));
    await waitFor(() => {
      expect(
        screen.getAllByText('Nộp slide báo cáo nhóm').length,
      ).toBeGreaterThanOrEqual(1);
    });

    // Switch to Settings tab: general HCMUS Moodle primary, separate optional Faculty Moodle, export/backup & cleanup buttons
    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' }));
    const expand = (name: RegExp) => {
      const row = screen.getByRole('button', { name, expanded: false });
      fireEvent.click(row);
      expect(row).toHaveAttribute('aria-expanded', 'true');
      return row;
    };
    expect(screen.queryByText('Đăng nhập Moodle Trường')).not.toBeInTheDocument();
    const data = expand(/^Sao lưu & dọn dữ liệu/);
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Xuất lịch (.ics)' }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Sao lưu (.json)' }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Xóa hạn nộp đã qua' }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Xóa toàn bộ tin cũ' }),
      ).toBeInTheDocument();
    });

    const moodle = expand(/^Moodle Trường/);
    expect(data).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: 'Đăng nhập Moodle Trường' })).toBeVisible();
    fireEvent.click(screen.getByText(/Nâng cao: Dán link/));
    expect(screen.getByText('Get calendar URL')).toBeVisible();
    expect(screen.getByLabelText('Link Xuất lịch .ics Moodle')).toHaveAttribute('type', 'password');
    const draft = 'https://courses.hcmus.edu.vn/calendar/export_execute.php?draft';
    fireEvent.change(screen.getByLabelText('Link Xuất lịch .ics Moodle'), { target: { value: draft } });
    fireEvent.click(moodle);
    expect(moodle).toHaveAttribute('aria-expanded', 'false');
    expand(/^Bộ lọc & cơ sở/);
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(await screen.findByText('Đã lưu bộ lọc.')).toBeVisible();
    expect((await getBridge().getSettings()).generalMoodleIcsUrl).not.toBe(draft);
    expand(/^Moodle Trường/);
    fireEvent.click(screen.getByText(/Nâng cao: Dán link/));
    expect(screen.getByLabelText('Link Xuất lịch .ics Moodle')).toHaveValue(draft);
    expand(/^Tiện ích Chrome/);
    expect(screen.getByText('Kiểm tra kết nối')).toBeInTheDocument();
    expand(/^Gemini/);
    expect(screen.getByText(/Cách lấy API key/)).toBeVisible();
    expect(screen.getByText('Create API key')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Lưu khóa' })).toBeDisabled();

    expand(/^Moodle Khoa/);
    expect(
      screen.queryByPlaceholderText(/Dán mã courses\.fit\.hcmus\.edu\.vn/i),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByLabelText(/Dùng thêm Moodle riêng của Khoa/i),
    );
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Đăng nhập FIT Moodle' }),
      ).toBeInTheDocument();
    });

    expand(/^Nhóm Facebook/);
    const links = screen.getByLabelText(/Link nhóm cần tự đồng bộ/);
    fireEvent.change(links, { target: { value: 'https://example.org/groups/123/' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nhóm và đăng nhập Facebook' }));
    expect(screen.getByText(/Mỗi dòng cần một link/)).toBeVisible();
    fireEvent.change(links, { target: { value: 'https://m.facebook.com/groups/123/?ref=abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nhóm và đăng nhập Facebook' }));
    await waitFor(() => expect(links).toHaveValue('https://www.facebook.com/groups/123/'));
    expand(/^Tin FIT/);
    expect(screen.getByLabelText(/Tự lấy tin công khai/)).toBeVisible();

    // Verify unlink buttons appear for connected demo Outlook & Portal channels
    for (const channel of [/^Outlook/, /^Portal Sinh viên/]) {
      expand(channel);
      expect(screen.getByRole('button', { name: 'Hủy liên kết' })).toBeVisible();
    }
    expand(/^Chạy nền & thông báo/);

    // Toggle custom sail cursor off -> system
    fireEvent.click(
      screen.getByLabelText(/Dùng con trỏ chuột cánh buồm USTODATE/i),
    );
    await waitFor(() => {
      expect(
        container.querySelector('[data-cursor="system"]'),
      ).toBeInTheDocument();
    });

    // Open Spotlight Smart Search
    fireEvent.click(screen.getByText(/Tìm môn học, thầy cô, đrl/i));
    await waitFor(() => {
      expect(
        screen.getByPlaceholderText(/Tìm không dấu/i),
      ).toBeInTheDocument();
    });
  });
});



it('distinguishes a saved connection from a successful sync and prioritizes errors', () => {
  const status = { source: 'OUTLOOK' as const, label: 'Outlook', connected: true, itemsSyncedLastRun: 0 };
  expect(sourceCheck(undefined, false, false).state).toBe('missing');
  expect(sourceCheck(status, true, false).state).toBe('waiting');
  expect(sourceCheck(status, true, true).label).toBe('Đang cập nhật');
  const synced = { ...status, lastSyncedAt: '2026-12-24T10:00:00Z' };
  expect(sourceCheck(synced, true, false).state).toBe('ok');
  const failed = { ...synced, lastError: 'Hết phiên' };
  expect(sourceCheck(failed, true, false).state).toBe('error');
  expect(sourceCheck(failed, true, false, false).state).toBe('off');
});
