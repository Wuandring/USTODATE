import React from 'react';
import type { ConnectorStatus } from '../../shared/types';
import '../styles/settings-checklist.css';

type State = 'ok' | 'error' | 'waiting' | 'off' | 'missing' | 'option';
export type Check = { state: State; label: string };

export function sourceCheck(
  status: ConnectorStatus | undefined, linked: boolean, syncing: boolean, enabled = true,
): Check {
  if (!enabled) return { state: 'off', label: 'Đang tắt' };
  if (status?.lastError) return { state: 'error', label: 'Cần kiểm tra' };
  if (!linked) return { state: 'missing', label: 'Chưa liên kết' };
  if (status?.lastSyncedAt) return { state: 'ok', label: 'Đã đồng bộ' };
  return { state: 'waiting', label: syncing ? 'Đang cập nhật' : 'Chờ đồng bộ' };
}

interface RowProps {
  id: string;
  title: string;
  hint: string;
  check: Check;
  active: string | null;
  toggle: (id: string | null) => void;
  children: React.ReactNode;
}

export function ChecklistRow({id, title, hint, check, active, toggle, children}: RowProps) {
  const expanded = active === id;
  return (
    <div className="setup-row" data-state={check.state}>
      <h3>
        <button type="button" className="setup-toggle" aria-expanded={expanded}
          aria-controls={'setup-' + id} onClick={event => {
            const button = event.currentTarget;
            toggle(expanded ? null : id);
            if (!expanded) requestAnimationFrame(() => {
              button.parentElement?.parentElement?.scrollIntoView?.({ block: 'nearest' });
            });
          }}>
          <span aria-hidden="true" className="setup-mark">
            {{ ok: '✓', error: '!', waiting: '…', off: '–', missing: '', option: '•' }[check.state]}
          </span>
          <span><strong>{title}</strong><small>{hint}</small></span>
          <span className="setup-label">{check.label}</span>
          <span className="setup-arrow" aria-hidden="true" />
        </button>
      </h3>
      <div id={'setup-' + id} hidden={!expanded}>
        {expanded && <div className="setup-body">{children}</div>}
      </div>
    </div>
  );
}
