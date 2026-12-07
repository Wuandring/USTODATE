import React from 'react';
import { PixelLampSprite } from './PixelSprites';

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
      title={isNight ? 'Chuyển sang giao diện Nắng sớm' : 'Bật chế độ Đèn bàn đêm'}
      aria-label="Chuyển chế độ Nắng sớm hoặc Đèn bàn đêm"
      className="px-btn"
      style={{
        backgroundColor: isNight ? 'var(--sticky-butter)' : 'var(--paper-soft)',
      }}
    >
      <PixelLampSprite isNight={isNight} size={18} />
      <span>{isNight ? 'Đèn đêm' : 'Nắng sớm'}</span>
    </button>
  );
};
