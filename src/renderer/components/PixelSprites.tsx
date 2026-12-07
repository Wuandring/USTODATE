import React from 'react';
import type { StickerType } from '../../shared/types';

/**
 * Crisp 16x16 pixel-art sprout notebook brand mark.
 */
export const PixelDeskLogo: React.FC<{ size?: number }> = ({ size = 24 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    shapeRendering="crispEdges"
    aria-hidden="true"
  >
    {/* Outline */}
    <rect x="2" y="2" width="12" height="12" fill="#243238" />
    {/* Notebook cover */}
    <rect x="3" y="3" width="10" height="10" fill="#FFF2A6" />
    {/* Spine */}
    <rect x="3" y="3" width="2" height="10" fill="#52B788" />
    {/* Pixel sprout leaf */}
    <rect x="8" y="8" width="1" height="3" fill="#2D6A4F" />
    <rect x="6" y="6" width="2" height="2" fill="#40916C" />
    <rect x="9" y="5" width="2" height="2" fill="#52B788" />
    <rect x="7" y="7" width="2" height="1" fill="#40916C" />
  </svg>
);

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
    {/* Warm light beam in night mode */}
    {isNight && (
      <>
        <rect x="4" y="8" width="5" height="2" fill="#FFD166" opacity="0.45" />
        <rect x="3" y="10" width="6" height="3" fill="#FFD166" opacity="0.28" />
      </>
    )}
    {/* Shade */}
    <rect x="4" y="3" width="5" height="1" fill="#243238" />
    <rect x="3" y="4" width="7" height="3" fill="#243238" />
    <rect
      x="4"
      y="4"
      width="5"
      height="2"
      fill={isNight ? '#FFB703' : '#A8E6CF'}
    />
    {/* Bulb */}
    <rect
      x="6"
      y="7"
      width="2"
      height="1"
      fill={isNight ? '#FFF3B0' : '#E2E8F0'}
    />
    {/* Stand arm & base */}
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
  CLASS: { main: '#40916C', hi: '#95D5B2', label: 'Lịch học' },
  DRL: { main: '#E09F1F', hi: '#FFE082', label: 'Điểm rèn luyện' },
  SEMINAR: { main: '#7B61FF', hi: '#C9BFFF', label: 'Chuyên đề' },
  DEADLINE: { main: '#E86A33', hi: '#FFB38A', label: 'Deadline' },
  EXAM: { main: '#D6336C', hi: '#FAA2C1', label: 'Lịch thi' },
  LECTURER: { main: '#2B8A9E', hi: '#99E2F2', label: 'Giảng viên' },
  OVERRIDE: { main: '#0CA678', hi: '#96F2D7', label: 'Đổi lịch / Phòng' },
  TUITION: { main: '#D97706', hi: '#FDE68A', label: 'Học phí & ĐKHP' },
  CONFLICT: { main: '#E03131', hi: '#FFA8A8', label: 'Chạy CS1↔CS2' },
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
      <rect x="2" y="1" width="4" height="6" fill="#243238" />
      <rect x="1" y="2" width="6" height="4" fill="#243238" />
      <rect x="2" y="2" width="4" height="4" fill={c.main} />
      <rect x="2" y="2" width="2" height="2" fill={c.hi} />
    </svg>
  );
};

/**
 * Tiny 16x16 pixel potted plant desk prop.
 */
export const PixelPlantPot: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    shapeRendering="crispEdges"
    aria-hidden="true"
  >
    {/* Leaves */}
    <rect x="7" y="4" width="2" height="5" fill="#2D6A4F" />
    <rect x="4" y="4" width="3" height="2" fill="#52B788" />
    <rect x="9" y="3" width="3" height="2" fill="#74C69D" />
    <rect x="5" y="6" width="2" height="1" fill="#40916C" />
    {/* Terracotta pot */}
    <rect x="4" y="9" width="8" height="2" fill="#C97A4B" />
    <rect x="5" y="11" width="6" height="3" fill="#A85D34" />
    <rect x="5" y="9" width="2" height="1" fill="#E39D71" />
  </svg>
);

/**
 * Warm 16x16 pixel mug with subtle steam for empty-day resting state.
 */
export const PixelCoffeeMug: React.FC<{ size?: number }> = ({ size = 28 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    shapeRendering="crispEdges"
    aria-hidden="true"
  >
    {/* Steam */}
    <rect x="5" y="2" width="1" height="2" fill="currentColor" opacity="0.45" />
    <rect x="8" y="1" width="1" height="3" fill="currentColor" opacity="0.45" />
    {/* Mug body */}
    <rect x="3" y="6" width="8" height="7" fill="#FFF3B8" stroke="#243238" strokeWidth="1" />
    <rect x="4" y="6" width="6" height="2" fill="#8C5A3C" />
    {/* Handle */}
    <rect x="11" y="7" width="2" height="1" fill="#243238" />
    <rect x="12" y="8" width="1" height="3" fill="#243238" />
    <rect x="11" y="11" width="2" height="1" fill="#243238" />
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
      fill={pinned ? '#E09F1F' : 'none'}
      stroke="currentColor"
      strokeWidth="1.2"
    />
    {pinned && <rect x="4" y="7" width="2" height="2" fill="var(--paper-soft)" />}
  </svg>
);
