import React from 'react';
import type { StickerType } from '../../shared/types';

/**
 * USTODATE pixel emblem matching resources/logo.svg (#bg, #navy-arch, #update-arrow, #upper-sail, #chunky-atom, #middle-wave, #lower-sail).
 */
export const UstodateLogoMark: React.FC<{
  height?: number;
  syncing?: boolean;
}> = ({ height = 30, syncing = false }) => {
  const width = Math.round(height * (57 / 47));
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 57 47"
      shapeRendering="crispEdges"
      className={`px-logo-mark ${syncing ? 'is-syncing' : ''}`}
      aria-hidden="true"
    >
      <g id="bg">
        <rect x="3" y="1" width="51" height="45" fill="#CBD5E1" />
        <rect x="1" y="3" width="55" height="41" fill="#CBD5E1" />
        <rect x="2" y="2" width="53" height="43" fill="#CBD5E1" />
        <rect x="4" y="3" width="49" height="41" fill="#FFFFFF" />
        <rect x="3" y="4" width="51" height="39" fill="#FFFFFF" />
      </g>

      <g id="navy-arch" fill="#1D3668">
        <rect x="24" y="5" width="9" height="1" />
        <rect x="21" y="6" width="15" height="1" />
        <rect x="19" y="7" width="19" height="1" />
        <rect x="17" y="8" width="23" height="1" />
        <rect x="16" y="9" width="9" height="1" /><rect x="32" y="9" width="9" height="1" />
        <rect x="15" y="10" width="7" height="1" /><rect x="35" y="10" width="7" height="1" />
        <rect x="14" y="11" width="6" height="1" /><rect x="37" y="11" width="6" height="1" />
        <rect x="13" y="12" width="6" height="1" /><rect x="38" y="12" width="6" height="1" />
        <rect x="12" y="13" width="5" height="1" /><rect x="40" y="13" width="5" height="1" />
        <rect x="11" y="14" width="5" height="1" /><rect x="41" y="14" width="5" height="1" />
        <rect x="11" y="15" width="4" height="1" /><rect x="42" y="15" width="4" height="1" />
        <rect x="10" y="16" width="5" height="1" /><rect x="42" y="16" width="5" height="1" />
        <rect x="10" y="17" width="4" height="1" /><rect x="43" y="17" width="4" height="1" />
        <rect x="9" y="18" width="5" height="1" /><rect x="43" y="18" width="5" height="1" />
        <rect x="9" y="19" width="4" height="2" />
        <rect x="8" y="21" width="5" height="1" />
        <rect x="8" y="22" width="4" height="7" />
        <rect x="8" y="29" width="5" height="1" />
        <rect x="9" y="30" width="4" height="2" />
        <rect x="9" y="32" width="5" height="1" />
        <rect x="10" y="33" width="4" height="1" />
        <rect x="10" y="34" width="5" height="1" />
        <rect x="11" y="35" width="5" height="1" />
        <rect x="11" y="36" width="6" height="1" />
        <rect x="12" y="37" width="5" height="1" />
        <rect x="13" y="38" width="4" height="1" />
      </g>

      <g id="update-arrow" fill="#E11D48" className="px-logo-arrow">
        <rect x="44" y="21" width="5" height="1" />
        <rect x="45" y="22" width="4" height="7" />
        <rect x="44" y="29" width="5" height="1" />
        <rect x="44" y="30" width="4" height="1" />
        <rect x="43" y="31" width="5" height="1" />
        <rect x="43" y="32" width="4" height="1" />
        <rect x="40" y="33" width="10" height="1" />
        <rect x="40" y="34" width="9" height="1" />
        <rect x="40" y="35" width="8" height="1" />
        <rect x="40" y="36" width="7" height="1" />
        <rect x="40" y="37" width="6" height="1" />
        <rect x="40" y="38" width="5" height="1" />
        <rect x="40" y="39" width="3" height="1" />
        <rect x="40" y="40" width="2" height="1" />
      </g>

      <g id="upper-sail" fill="#1D3668">
        <rect x="33" y="12" width="1" height="1" />
        <rect x="32" y="13" width="2" height="1" />
        <rect x="30" y="14" width="4" height="1" />
        <rect x="29" y="15" width="5" height="1" />
        <rect x="28" y="16" width="6" height="1" />
        <rect x="26" y="17" width="7" height="1" />
        <rect x="25" y="18" width="8" height="1" />
        <rect x="23" y="19" width="10" height="1" />
        <rect x="22" y="20" width="11" height="1" />
        <rect x="21" y="21" width="12" height="1" />
        <rect x="20" y="22" width="12" height="1" />
        <rect x="19" y="23" width="13" height="1" />
        <rect x="18" y="24" width="14" height="2" />
        <rect x="19" y="26" width="13" height="1" />
        <rect x="20" y="27" width="12" height="1" />
        <rect x="22" y="28" width="9" height="1" />
        <rect x="25" y="29" width="6" height="1" />
        <rect x="28" y="30" width="3" height="1" />
      </g>

      <g id="chunky-atom" fill="#FFFFFF" className="px-logo-atom">
        <rect x="23" y="21" width="2" height="2" />
        <rect x="28" y="21" width="2" height="2" />
        <rect x="25" y="23" width="3" height="3" />
        <rect x="23" y="26" width="2" height="2" />
        <rect x="28" y="26" width="2" height="2" />
      </g>

      <g id="middle-wave" fill="#2563EB" className="px-logo-wave">
        <rect x="18" y="28" width="1" height="2" />
        <rect x="19" y="29" width="1" height="2" />
        <rect x="20" y="30" width="2" height="2" />
        <rect x="22" y="31" width="3" height="2" />
        <rect x="25" y="32" width="3" height="2" />
        <rect x="28" y="33" width="3" height="2" />
        <rect x="31" y="34" width="2" height="2" />
        <rect x="33" y="35" width="2" height="2" />
        <rect x="35" y="36" width="1" height="2" />
        <rect x="36" y="37" width="1" height="5" />
        <rect x="37" y="38" width="1" height="4" />
      </g>

      <g id="lower-sail" fill="#1D3668">
        <rect x="19" y="33" width="1" height="4" />
        <rect x="20" y="34" width="1" height="6" />
        <rect x="21" y="34" width="1" height="8" />
        <rect x="22" y="35" width="3" height="7" />
        <rect x="25" y="36" width="3" height="6" />
        <rect x="28" y="37" width="3" height="5" />
        <rect x="31" y="38" width="2" height="4" />
        <rect x="33" y="39" width="1" height="3" />
      </g>
    </svg>
  );
};

/**
 * Exact pixel-art wordmark from resources/logo.svg (x=4..53, y=46..53).
 */
export const UstodatePixelWordmark: React.FC<{
  height?: number;
  isNight?: boolean;
}> = ({ height = 14, isNight = false }) => {
  const width = height * 7;
  const usColor = isNight ? '#E2ECF9' : '#1D3668';
  const toColor = isNight ? '#60A5FA' : '#2563EB';
  const dateColor = isNight ? '#FB7185' : '#E11D48';

  return (
    <svg
      width={width}
      height={height}
      viewBox="4 46 49 7"
      shapeRendering="crispEdges"
      className="px-wordmark"
      aria-hidden="true"
    >
      <g fill={usColor}>
        <rect x="4" y="46" width="2" height="6" />
        <rect x="7" y="46" width="2" height="6" />
        <rect x="5" y="52" width="3" height="1" />
        <rect x="11" y="46" width="4" height="1" />
        <rect x="10" y="47" width="2" height="2" />
        <rect x="11" y="49" width="3" height="1" />
        <rect x="13" y="50" width="2" height="2" />
        <rect x="10" y="52" width="4" height="1" />
      </g>

      <g fill={toColor}>
        <rect x="16" y="46" width="6" height="1" />
        <rect x="18" y="47" width="2" height="6" />
        <rect x="24" y="46" width="3" height="1" />
        <rect x="23" y="47" width="2" height="5" />
        <rect x="26" y="47" width="2" height="5" />
        <rect x="24" y="52" width="3" height="1" />
      </g>

      <g fill={dateColor}>
        <rect x="29" y="46" width="4" height="1" />
        <rect x="29" y="47" width="2" height="5" />
        <rect x="32" y="47" width="2" height="5" />
        <rect x="29" y="52" width="4" height="1" />
        <rect x="36" y="46" width="3" height="1" />
        <rect x="35" y="47" width="2" height="6" />
        <rect x="38" y="47" width="2" height="6" />
        <rect x="37" y="49" width="1" height="1" />
        <rect x="41" y="46" width="6" height="1" />
        <rect x="43" y="47" width="2" height="6" />
        <rect x="48" y="46" width="2" height="7" />
        <rect x="50" y="46" width="3" height="1" />
        <rect x="50" y="49" width="2" height="1" />
        <rect x="50" y="52" width="3" height="1" />
      </g>
    </svg>
  );
};

/**
 * Crisp 16x16 pixel-art desk lamp for Sunny Morning / Night Lamp toggle.
 */
export const PixelLampSprite: React.FC<{ isNight: boolean; size?: number }> = ({
  isNight,
  size = 20,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    shapeRendering="crispEdges"
    aria-hidden="true"
  >
    {isNight && (
      <>
        <rect x="4" y="8" width="5" height="2" fill="#FBBF24" opacity="0.48" />
        <rect x="3" y="10" width="6" height="3" fill="#FBBF24" opacity="0.26" />
      </>
    )}
    <rect x="4" y="3" width="5" height="1" fill="#1D3668" />
    <rect x="3" y="4" width="7" height="3" fill="#1D3668" />
    <rect
      x="4"
      y="4"
      width="5"
      height="2"
      fill={isNight ? '#FFB703' : '#FDE68A'}
    />
    <rect
      x="6"
      y="7"
      width="2"
      height="1"
      fill={isNight ? '#FEF08A' : '#E2E8F0'}
    />
    <rect x="10" y="5" width="2" height="2" fill="currentColor" />
    <rect x="11" y="7" width="2" height="6" fill="currentColor" />
    <rect x="8" y="13" width="6" height="2" fill="currentColor" />
  </svg>
);

/**
 * Crisp 12x12 pixel-art magnifying glass for Smart Search.
 */
export const PixelSearchIcon: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 12 12"
    shapeRendering="crispEdges"
    aria-hidden="true"
  >
    <rect x="2" y="1" width="4" height="1" fill="currentColor" />
    <rect x="1" y="2" width="1" height="4" fill="currentColor" />
    <rect x="6" y="2" width="1" height="4" fill="currentColor" />
    <rect x="2" y="6" width="4" height="1" fill="currentColor" />
    <rect x="6" y="6" width="1" height="1" fill="currentColor" />
    <rect x="7" y="7" width="2" height="2" fill="currentColor" />
    <rect x="9" y="9" width="2" height="2" fill="currentColor" />
  </svg>
);

const PIP_COLORS: Record<StickerType, { main: string; hi: string; label: string }> = {
  CLASS: { main: '#2563EB', hi: '#93C5FD', label: 'Lịch học' },
  DRL: { main: '#D97706', hi: '#FDE68A', label: 'Điểm rèn luyện' },
  SEMINAR: { main: '#4F46E5', hi: '#C7D2FE', label: 'Chuyên đề' },
  DEADLINE: { main: '#E11D48', hi: '#FDA4AF', label: 'Deadline' },
  EXAM: { main: '#9333EA', hi: '#D8B4FE', label: 'Lịch thi' },
  LECTURER: { main: '#0284C7', hi: '#BAE6FD', label: 'Giảng viên' },
  OVERRIDE: { main: '#0D9488', hi: '#99F6E4', label: 'Đổi lịch / Phòng' },
  TUITION: { main: '#EA580C', hi: '#FED7AA', label: 'Học phí & ĐKHP' },
  CONFLICT: { main: '#BE123C', hi: '#FECDD3', label: 'Chạy CS1↔CS2' },
};

/**
 * 8x8 crisp pixel-art marker pip for calendar tiles and legend.
 */
export const PixelPip: React.FC<{ type: StickerType; size?: number }> = ({
  type,
  size = 10,
}) => {
  const c = PIP_COLORS[type] ?? PIP_COLORS.CLASS;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 8 8"
      shapeRendering="crispEdges"
      aria-label={c.label}
      role="img"
    >
      <rect x="2" y="1" width="4" height="6" fill="#1D3668" />
      <rect x="1" y="2" width="6" height="4" fill="#1D3668" />
      <rect x="2" y="2" width="4" height="4" fill={c.main} />
      <rect x="2" y="2" width="2" height="2" fill={c.hi} />
    </svg>
  );
};

/**
 * Clean 16x16 pixel mug with gentle steam animation for empty-day resting state.
 */
export const PixelCoffeeMug: React.FC<{ size?: number }> = ({ size = 28 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    shapeRendering="crispEdges"
    aria-hidden="true"
  >
    <rect x="5" y="2" width="1" height="2" fill="#D97706" className="px-steam-1" />
    <rect x="8" y="1" width="1" height="3" fill="#D97706" className="px-steam-2" />
    <rect x="3" y="6" width="8" height="7" fill="#FFF6D6" stroke="#1D3668" strokeWidth="1" />
    <rect x="4" y="6" width="6" height="2" fill="#8C5A3C" />
    <rect x="11" y="7" width="2" height="1" fill="#1D3668" />
    <rect x="12" y="8" width="1" height="3" fill="#1D3668" />
    <rect x="11" y="11" width="2" height="1" fill="#1D3668" />
  </svg>
);

/**
 * Compact 10x10 pixel bookmark ribbon for pinned items.
 */
export const PixelPinFlag: React.FC<{ pinned: boolean; size?: number }> = ({
  pinned,
  size = 11,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 10 10"
    shapeRendering="crispEdges"
    aria-hidden="true"
  >
    <rect
      x="2"
      y="1"
      width="6"
      height="8"
      fill={pinned ? '#E11D48' : 'none'}
      stroke="currentColor"
      strokeWidth="1.2"
    />
    {pinned && <rect x="4" y="7" width="2" height="2" fill="var(--paper-soft)" />}
  </svg>
);
