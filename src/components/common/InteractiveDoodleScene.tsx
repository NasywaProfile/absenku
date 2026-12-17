import React, { useEffect, useRef, useState } from 'react';

/**
 * Ilustrasi doodle halaman login: 12 karakter warna-warni yang lucu.
 * - Mata mengikuti kursor, berkedip, pipi merona, dan karakter bergoyang pelan.
 * - Klik/hover membuat karakter melompat kecil.
 * - Saat isExiting aktif (login berhasil), karakter melompat lalu terbang keluar ke atas satu per satu.
 */

type BlobEye = [number, number, number, number]; // cx, cy, radius, maxOffset

interface Blob {
  id: string;
  path: string;
  fill: string;
  eyes: [BlobEye, BlobEye];
  mouth: string;
  mouthWidth: number;
}

// Urutan dari belakang ke depan
const BLOBS: Blob[] = [
  { id: 'lime', path: 'M -40 680 C -40 430, 0 135, 100 135 C 200 135, 230 400, 225 680 Z', fill: '#9ACD75', eyes: [[70, 205, 7.5, 7], [130, 205, 7.5, 7]], mouth: 'M 88 238 Q 100 255 112 238', mouthWidth: 4 },
  { id: 'mint', path: 'M 130 650 C 130 460, 160 210, 260 210 C 360 210, 390 420, 390 650 L 130 650 Z', fill: '#6CE5C8', eyes: [[218, 245, 7, 6.5], [262, 245, 7, 6.5]], mouth: 'M 230 275 Q 240 290 250 275', mouthWidth: 3.8 },
  { id: 'slate', path: 'M 290 680 C 288 380, 318 170, 388 170 C 458 170, 488 380, 485 680 Z', fill: '#576C87', eyes: [[362, 235, 7, 6.5], [414, 235, 7, 6.5]], mouth: 'M 376 267 Q 388 282 400 267', mouthWidth: 3.8 },
  { id: 'purple', path: 'M 380 650 C 380 480, 400 180, 495 180 C 580 180, 610 260, 610 400 C 610 470, 615 540, 595 650 L 380 650 Z', fill: '#756792', eyes: [[475, 220, 7, 6.5], [525, 220, 7, 6.5]], mouth: 'M 490 250 Q 500 264 510 250', mouthWidth: 3.8 },
  { id: 'sky', path: 'M 520 680 C 520 400, 600 140, 715 140 C 830 140, 850 360, 850 680 Z', fill: '#53A2BD', eyes: [[675, 195, 7.5, 7], [735, 195, 7.5, 7]], mouth: 'M 693 225 Q 705 240 717 225', mouthWidth: 4 },
  { id: 'peach', path: 'M -50 750 C -50 500, 30 310, 165 310 C 295 310, 335 480, 335 750 Z', fill: '#FFA573', eyes: [[130, 365, 7.5, 7], [195, 365, 7.5, 7]], mouth: 'M 148 402 Q 163 420 178 402', mouthWidth: 4 },
  { id: 'coral', path: 'M 175 750 C 175 520, 240 370, 350 370 C 460 370, 510 500, 510 750 Z', fill: '#FA8065', eyes: [[320, 420, 6.5, 6.5], [375, 420, 6.5, 6.5]], mouth: 'M 338 450 Q 348 464 358 450', mouthWidth: 3.8 },
  { id: 'yellow', path: 'M 430 750 C 430 540, 500 385, 605 385 C 705 385, 725 520, 725 750 Z', fill: '#FCE16B', eyes: [[545, 435, 6.5, 6.5], [595, 435, 6.5, 6.5]], mouth: 'M 560 465 Q 570 480 580 465', mouthWidth: 3.8 },
  { id: 'lemon', path: 'M 620 750 C 620 540, 690 390, 775 390 C 830 390, 850 480, 850 750 Z', fill: '#D5FF57', eyes: [[720, 425, 6, 6], [765, 425, 6, 6]], mouth: 'M 735 450 Q 743 460 751 450', mouthWidth: 3.6 },
  { id: 'pink', path: 'M -50 750 C -50 600, 30 460, 175 460 C 320 460, 345 610, 345 750 Z', fill: '#F677B2', eyes: [[145, 535, 7, 7], [205, 535, 7, 7]], mouth: 'M 160 575 Q 175 595 190 575', mouthWidth: 4.2 },
  { id: 'salmon', path: 'M 290 750 C 290 620, 360 520, 460 520 C 560 520, 610 630, 610 750 Z', fill: '#FA6E92', eyes: [[430, 585, 6.5, 6.5], [485, 585, 6.5, 6.5]], mouth: 'M 445 615 Q 458 632 470 615', mouthWidth: 3.8 },
  { id: 'red', path: 'M 530 750 C 530 610, 600 505, 705 505 C 810 505, 850 610, 850 750 Z', fill: '#F45F78', eyes: [[665, 575, 6.5, 6.5], [720, 575, 6.5, 6.5]], mouth: 'M 680 605 Q 693 622 705 605', mouthWidth: 3.8 },
];

export function InteractiveDoodleScene({
  className = 'w-full h-full',
  viewBox = '0 0 800 750',
  preserveAspectRatio = 'xMidYBottom slice',
  isExiting = false,
}: {
  className?: string;
  viewBox?: string;
  preserveAspectRatio?: string;
  isExiting?: boolean;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [mousePos, setMousePos] = useState({ x: 400, y: 400 });

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => setMousePos({ x: e.clientX, y: e.clientY });
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  const getEyeOffset = (cx: number, cy: number, maxOffset: number) => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return { dx: 0, dy: 0 };
    const point = svg.createSVGPoint();
    point.x = mousePos.x;
    point.y = mousePos.y;
    const target = point.matrixTransform(ctm.inverse());
    const deltaX = target.x - cx;
    const deltaY = target.y - cy;
    const distance = Math.hypot(deltaX, deltaY);
    if (distance === 0) return { dx: 0, dy: 0 };
    const angle = Math.atan2(deltaY, deltaX);
    const offset = Math.min(maxOffset, distance * 0.04);
    return { dx: Math.cos(angle) * offset, dy: Math.sin(angle) * offset };
  };

  return (
    <div className={`w-full h-full flex items-end justify-center bg-white select-none overflow-hidden relative ${className}`}>
      <svg
        ref={svgRef}
        viewBox={viewBox}
        className={`w-full h-full object-cover object-bottom relative z-10 ${isExiting ? 'doodle-exit' : ''}`}
        preserveAspectRatio={preserveAspectRatio}
      >
        {BLOBS.map((blob, index) => (
          <g key={blob.id} className="doodle-blob" style={{ ['--d' as string]: `${index * 0.06}s` }}>
            <path d={blob.path} fill={blob.fill} />
            {blob.eyes.map(([cx, cy], eyeIndex) => (
              <ellipse
                key={`blush-${eyeIndex}`}
                cx={cx + (eyeIndex === 0 ? -12 : 12)}
                cy={cy + 20}
                rx={10}
                ry={6}
                fill="#FF5C8A"
                opacity={0.35}
              />
            ))}
            <path d={blob.mouth} stroke="#111827" strokeWidth={blob.mouthWidth} strokeLinecap="round" fill="none" />
            {blob.eyes.map(([cx, cy, radius, maxOffset], eyeIndex) => {
              const { dx, dy } = getEyeOffset(cx, cy, maxOffset);
              return (
                <g key={`eye-${eyeIndex}`} className="doodle-eye" style={{ ['--b' as string]: `${(index * 0.37) % 4}s` }}>
                  <circle cx={cx + dx} cy={cy + dy} r={radius} fill="#111827" />
                  <circle cx={cx + dx - 1.4} cy={cy + dy - 1.8} r={radius * 0.28} fill="#FFFFFF" />
                </g>
              );
            })}
          </g>
        ))}
      </svg>
    </div>
  );
}
