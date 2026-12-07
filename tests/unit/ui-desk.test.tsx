// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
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

    // Switch to Academic tab (Học vụ)
    fireEvent.click(screen.getByRole('button', { name: 'Học vụ' }));
    await waitFor(() => {
      expect(screen.getByText(/Tổng kết Điểm/i)).toBeInTheDocument();
      expect(screen.getByText(/Thời khóa biểu tuần/i)).toBeInTheDocument();
    });

    // Switch to Settings tab: general HCMUS Moodle primary, separate optional Faculty Moodle, unlink & cleanup buttons
    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' }));
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Đăng nhập Moodle Trường' }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Xóa hạn nộp đã qua' }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Xóa toàn bộ tin cũ' }),
      ).toBeInTheDocument();
    });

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

    // Verify unlink buttons appear for connected demo Outlook & Portal channels
    expect(
      screen.getAllByRole('button', { name: 'Hủy liên kết' }).length,
    ).toBeGreaterThanOrEqual(2);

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
