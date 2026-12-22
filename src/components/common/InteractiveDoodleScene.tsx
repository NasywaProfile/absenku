import React, { useEffect, useRef } from 'react';

/**
 * Ilustrasi doodle halaman login: 12 karakter warna-warni yang tenang & ramah.
 * - Badan doodle tetap tenang (tidak loncat-loncat).
 * - Mata bulat putih besar (Varian 1) dengan pupil hitam yang bergerak halus 60fps mengikuti kursor + berkedip alami.
 * - Saat mengetik password tersembunyi (isLookingLeft), semua pupil melirik halus ke arah kiri.
 */

type BlobEye = [number, number, number, number, number]; // cx, cy, scleraR, pupilR, maxOffset

interface Blob {
  id: string;
  path: string;
  fill: string;
  eyes: [BlobEye, BlobEye];
  mouth: string;
}

// Urutan dari belakang ke depan
const BLOBS: Blob[] = [
  { id: 'lime',   path: 'M -40 680 C -40 430, 0 135, 100 135 C 200 135, 230 400, 225 680 Z', fill: '#9ACD75', eyes: [[72, 205, 16, 10.5, 4.5], [128, 205, 16, 10.5, 4.5]], mouth: 'M 92 228 Q 100 240 108 228' },
  { id: 'mint',   path: 'M 130 650 C 130 460, 160 210, 260 210 C 360 210, 390 420, 390 650 L 130 650 Z', fill: '#6CE5C8', eyes: [[220, 248, 15, 10, 4.2], [268, 248, 15, 10, 4.2]], mouth: 'M 237 268 Q 244 279 251 268' },
  { id: 'slate',  path: 'M 290 680 C 288 380, 318 170, 388 170 C 458 170, 488 380, 485 680 Z', fill: '#576C87', eyes: [[364, 238, 15, 10, 4.2], [412, 238, 15, 10, 4.2]], mouth: 'M 381 258 Q 388 269 395 258' },
  { id: 'purple', path: 'M 380 650 C 380 480, 400 180, 495 180 C 580 180, 610 260, 610 400 C 610 470, 615 540, 595 650 L 380 650 Z', fill: '#756792', eyes: [[474, 225, 15, 10, 4.2], [524, 225, 15, 10, 4.2]], mouth: 'M 492 246 Q 499 257 506 246' },
  { id: 'sky',    path: 'M 520 680 C 520 400, 600 140, 715 140 C 830 140, 850 360, 850 680 Z', fill: '#53A2BD', eyes: [[676, 200, 16.5, 11, 4.5], [734, 200, 16.5, 11, 4.5]], mouth: 'M 697 222 Q 705 234 713 222' },
  { id: 'peach',  path: 'M -50 750 C -50 500, 30 310, 165 310 C 295 310, 335 480, 335 750 Z', fill: '#FFA573', eyes: [[134, 370, 17, 11.2, 4.8], [192, 370, 17, 11.2, 4.8]], mouth: 'M 155 392 Q 163 404 171 392' },
  { id: 'coral',  path: 'M 175 750 C 175 520, 240 370, 350 370 C 460 370, 510 500, 510 750 Z', fill: '#FA8065', eyes: [[322, 425, 15.5, 10.2, 4.4], [376, 425, 15.5, 10.2, 4.4]], mouth: 'M 341 446 Q 349 458 357 446' },
  { id: 'yellow', path: 'M 430 750 C 430 540, 500 385, 605 385 C 705 385, 725 520, 725 750 Z', fill: '#FCE16B', eyes: [[548, 438, 15.5, 10.2, 4.4], [600, 438, 15.5, 10.2, 4.4]], mouth: 'M 566 458 Q 574 470 582 458' },
  { id: 'lemon',  path: 'M 620 750 C 620 540, 690 390, 775 390 C 830 390, 850 480, 850 750 Z', fill: '#D5FF57', eyes: [[720, 430, 14, 9.2, 4.0], [766, 430, 14, 9.2, 4.0]], mouth: 'M 736 449 Q 743 459 750 449' },
  { id: 'pink',   path: 'M -50 750 C -50 600, 30 460, 175 460 C 320 460, 345 610, 345 750 Z', fill: '#F677B2', eyes: [[146, 540, 17, 11.2, 4.8], [204, 540, 17, 11.2, 4.8]], mouth: 'M 167 562 Q 175 574 183 562' },
  { id: 'salmon', path: 'M 290 750 C 290 620, 360 520, 460 520 C 560 520, 610 630, 610 750 Z', fill: '#FA6E92', eyes: [[432, 588, 15.5, 10.2, 4.4], [484, 588, 15.5, 10.2, 4.4]], mouth: 'M 450 608 Q 458 620 466 608' },
  { id: 'red',    path: 'M 530 750 C 530 610, 600 505, 705 505 C 810 505, 850 610, 850 750 Z', fill: '#F45F78', eyes: [[666, 578, 15.5, 10.2, 4.4], [718, 578, 15.5, 10.2, 4.4]], mouth: 'M 684 598 Q 692 610 700 598' },
];

export function InteractiveDoodleScene({
  className = 'w-full h-full',
  viewBox = '0 40 800 710',
  preserveAspectRatio = 'xMidYMax slice',
  isExiting = false,
  isLookingLeft = false,
}: {
  className?: string;
  viewBox?: string;
  preserveAspectRatio?: string;
  isExiting?: boolean;
  isLookingLeft?: boolean;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const pupilRefs = useRef<
    Record<
      string,
      {
        pupil: SVGCircleElement | null;
        cx: number;
        cy: number;
        maxOffset: number;
        curOx: number;
        curOy: number;
      }
    >
  >({});
  const targetMouseRef = useRef({ x: 500, y: 360 });
  const isLookingLeftRef = useRef(isLookingLeft);

  useEffect(() => {
    isLookingLeftRef.current = isLookingLeft;
  }, [isLookingLeft]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      targetMouseRef.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener('mousemove', handleMouseMove, { passive: true });

    let frameId = 0;
    const animate = () => {
      const svg = svgRef.current;
      const ctm = svg?.getScreenCTM();
      let localTarget: DOMPoint | null = null;

      if (svg && ctm && !isLookingLeftRef.current) {
        const point = svg.createSVGPoint();
        point.x = targetMouseRef.current.x;
        point.y = targetMouseRef.current.y;
        localTarget = point.matrixTransform(ctm.inverse());
      }

      for (const key of Object.keys(pupilRefs.current)) {
        const item = pupilRefs.current[key];
        if (!item.pupil) continue;

        let targetOx = 0;
        let targetOy = 0;

        if (isLookingLeftRef.current) {
          // Melirik penuh ke arah kiri saat user mengetik password
          targetOx = -item.maxOffset;
          targetOy = 0;
        } else if (localTarget) {
          const dx = localTarget.x - item.cx;
          const dy = localTarget.y - item.cy;
          const dist = Math.hypot(dx, dy);
          if (dist > 0) {
            const angle = Math.atan2(dy, dx);
            const off = Math.min(item.maxOffset, dist * 0.035);
            targetOx = Math.cos(angle) * off;
            targetOy = Math.sin(angle) * off;
          }
        }

        // Interpolasi halus 60fps
        item.curOx += (targetOx - item.curOx) * 0.16;
        item.curOy += (targetOy - item.curOy) * 0.16;

        item.pupil.setAttribute('cx', String(item.cx + item.curOx));
        item.pupil.setAttribute('cy', String(item.cy + item.curOy));
      }

      frameId = window.requestAnimationFrame(animate);
    };

    frameId = window.requestAnimationFrame(animate);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.cancelAnimationFrame(frameId);
    };
  }, []);

  return (
    <div className={`w-full h-full flex items-end justify-center select-none overflow-hidden relative ${className}`}>
      <svg
        ref={svgRef}
        viewBox={viewBox}
        className={`w-full h-full object-cover object-bottom relative z-10 ${isExiting ? 'doodle-exit' : ''}`}
        preserveAspectRatio={preserveAspectRatio}
      >
        {BLOBS.map((blob, index) => (
          <g key={blob.id} className="doodle-blob">
            <path d={blob.path} fill={blob.fill} />
            <path
              d={blob.mouth}
              stroke="#111827"
              strokeWidth={4.2}
              strokeLinecap="round"
              fill="none"
            />
            {blob.eyes.map(([cx, cy, scleraR, pupilR, maxOffset], eyeIndex) => {
              const refKey = `${blob.id}-${eyeIndex}`;
              return (
                <g
                  key={`eye-${eyeIndex}`}
                  className="doodle-eye"
                  style={{ ['--b' as string]: `${(index * 0.41) % 4.5}s` }}
                >
                  <circle cx={cx} cy={cy} r={scleraR} fill="#FFFFFF" />
                  <circle
                    ref={(el) => {
                      const prev = pupilRefs.current[refKey];
                      pupilRefs.current[refKey] = {
                        pupil: el,
                        cx,
                        cy,
                        maxOffset,
                        curOx: prev?.curOx ?? 0,
                        curOy: prev?.curOy ?? 0,
                      };
                    }}
                    cx={cx}
                    cy={cy}
                    r={pupilR}
                    fill="#0F172A"
                  />
                </g>
              );
            })}
          </g>
        ))}
      </svg>
    </div>
  );
}
