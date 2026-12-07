// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../../src/renderer/App';

describe('USTODATE Pixel Study Desk UI', () => {
  it('renders unified top bar + calendar, toggles Night Lamp mode, opens Smart Search, and switches tabs', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('USTODATE')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Lịch' })).toBeInTheDocument();
    });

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

    // Open Spotlight Smart Search
    fireEvent.click(screen.getByText(/Tìm nhanh không dấu/i));
    await waitFor(() => {
      expect(
        screen.getByPlaceholderText(/Tìm thông minh không dấu/i),
      ).toBeInTheDocument();
    });
  });
});
