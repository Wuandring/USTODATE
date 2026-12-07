import React from 'react';

interface CozyDeskLampProps {
  mode: 'MORNING' | 'NIGHT_LAMP';
  onToggle: () => void;
}

export const CozyDeskLamp: React.FC<CozyDeskLampProps> = ({ mode, onToggle }) => {
  const isNight = mode === 'NIGHT_LAMP';

  return (
    <button
      type="button"
      onClick={onToggle}
      title={isNight ? 'Bật nắng sáng ban mai' : 'Bật đèn bàn học đêm ấm áp'}
      aria-label="Chuyển chế độ Nắng sớm hoặc Đèn bàn đêm"
      className="cel-btn flex items-center gap-2 px-3 py-1.5"
      style={{
        backgroundColor: isNight ? '#52461f' : '#fff2a6',
        color: 'var(--ink-outline)',
      }}
    >
      <svg
        width="30"
        height="30"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Lamp glow beam when night mode */}
        {isNight && (
          <path
            d="M11 19L4 34H30L23 19H11Z"
            fill="#FFD166"
            fillOpacity="0.45"
          />
        )}
        {/* Lamp arm & stand */}
        <path
          d="M25 31H15M22 31V18L17 11"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Lamp shade */}
        <path
          d="M11 19L15 9H21L24 19H11Z"
          fill={isNight ? '#FFB703' : '#A8E6CF'}
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        {/* Pull cord */}
        <line
          x1="14"
          y1="19"
          x2="14"
          y2="25"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="14" cy="26" r="2" fill="#FF6B6B" stroke="currentColor" strokeWidth="1.5" />
      </svg>
      <span className="text-xs font-extrabold whitespace-nowrap">
        {isNight ? 'Đèn đêm' : 'Nắng sớm'}
      </span>
    </button>
  );
};
