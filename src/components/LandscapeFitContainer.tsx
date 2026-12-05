import React, { useEffect, useRef, useState } from 'react';

interface LandscapeFitContainerProps {
  children: React.ReactNode;
  minWidth?: number;
  minHeight?: number;
  className?: string;
}

function measureStageLayout(
  el: HTMLElement | null,
  minWidth: number,
  minHeight: number
): { scale: number; logicalWidth: number; logicalHeight: number; stageMaxHeight?: number } {
  if (typeof window === 'undefined') {
    return { scale: 1, logicalWidth: minWidth, logicalHeight: minHeight };
  }
  const vv = window.visualViewport;
  const rawW = el && el.clientWidth > 0 ? el.clientWidth : window.innerWidth;
  const rawH = el && el.clientHeight > 0 ? el.clientHeight : window.innerHeight;
  const w = Math.min(rawW, vv?.width ? Math.floor(vv.width) : rawW, window.innerWidth);
  const h = Math.min(rawH, vv?.height ? Math.floor(vv.height) : rawH, window.innerHeight);
  if (w <= 0 || h <= 0) {
    return { scale: 1, logicalWidth: minWidth, logicalHeight: minHeight };
  }

  const isCoarsePointer =
    window.matchMedia?.('(pointer: coarse)').matches || (navigator.maxTouchPoints ?? 0) > 0;
  const isNarrowPhone = isCoarsePointer && w < 1024;

  let scale = 1;
  let logicalWidth = w;
  let logicalHeight = h;

  if (w < minWidth || h < minHeight) {
    scale = Math.max(0.25, Math.min(w / minWidth, h / minHeight));
    logicalWidth = Math.max(minWidth, Math.floor(w / scale));
    logicalHeight = Math.max(minHeight, Math.floor(h / scale));
  }

  // If a mobile phone loads inside a tall preview iframe (where w ~ 740 but h ~ 640 while
  // only ~360-420px is physically visible at once), keep the interactive stage within ~480
  // logical px so top-to-bottom UI stays 100% on-screen with zero clipping.
  const phoneMaxLogicalH = Math.max(minHeight, 480);
  const stageMaxHeight =
    isNarrowPhone && logicalHeight > phoneMaxLogicalH ? phoneMaxLogicalH : undefined;

  return {
    scale,
    logicalWidth,
    logicalHeight,
    stageMaxHeight,
  };
}

export interface MatchViewportMetrics {
  width: number;
  height: number;
  clampedHeight?: number;
  isCompactViewport: boolean;
}

export function measureMatchViewportBox(
  rawW?: number,
  rawH?: number,
  isCoarseOverride?: boolean
): MatchViewportMetrics {
  const hasWin = typeof window !== 'undefined';
  const vv = hasWin ? window.visualViewport : undefined;
  const baseW =
    typeof rawW === 'number' && rawW > 0
      ? rawW
      : hasWin
      ? window.innerWidth
      : 1280;
  const baseH =
    typeof rawH === 'number' && rawH > 0
      ? rawH
      : hasWin
      ? window.innerHeight
      : 720;

  const w = Math.max(
    1,
    vv?.width && typeof rawW !== 'number' ? Math.min(baseW, Math.floor(vv.width)) : baseW
  );
  const h = Math.max(
    1,
    vv?.height && typeof rawH !== 'number' ? Math.min(baseH, Math.floor(vv.height)) : baseH
  );

  const isCoarsePointer =
    typeof isCoarseOverride === 'boolean'
      ? isCoarseOverride
      : hasWin &&
        (Boolean(window.matchMedia?.('(pointer: coarse)').matches) ||
          (navigator.maxTouchPoints ?? 0) > 0);
  const isNarrowPhone = isCoarsePointer && w < 1024;

  // Match the exact mobile preview iframe clamp used by LandscapeFitContainer so
  // the 3D viewport, center crosshair, and bottom touch HUD all stay inside the visible screen.
  const scaleAgainstMin = w < 1000 ? Math.max(0.25, w / 1000) : 1;
  const clampedPhoneVisH = Math.min(h, Math.max(350, Math.round(480 * scaleAgainstMin)));
  const clampedHeight =
    isNarrowPhone && h > clampedPhoneVisH + 24 ? clampedPhoneVisH : undefined;
  const effectiveH = clampedHeight ?? h;
  const isCompactViewport = isCoarsePointer || w < 1024 || effectiveH <= 480;

  return {
    width: w,
    height: effectiveH,
    clampedHeight,
    isCompactViewport,
  };
}

export function useMatchViewport(): MatchViewportMetrics {
  const [metrics, setMetrics] = useState<MatchViewportMetrics>(() =>
    measureMatchViewportBox()
  );

  useEffect(() => {
    let timerIds: number[] = [];
    const compute = () => {
      const next = measureMatchViewportBox();
      setMetrics((prev) =>
        prev.width === next.width &&
        prev.height === next.height &&
        prev.clampedHeight === next.clampedHeight &&
        prev.isCompactViewport === next.isCompactViewport
          ? prev
          : next
      );
    };
    const handleDelayed = () => {
      compute();
      timerIds.forEach((id) => window.clearTimeout(id));
      timerIds = [
        window.setTimeout(compute, 60),
        window.setTimeout(compute, 180),
        window.setTimeout(compute, 420),
      ];
    };
    compute();
    window.addEventListener('resize', handleDelayed);
    window.addEventListener('orientationchange', handleDelayed);
    window.visualViewport?.addEventListener('resize', compute);
    return () => {
      timerIds.forEach((id) => window.clearTimeout(id));
      window.removeEventListener('resize', handleDelayed);
      window.removeEventListener('orientationchange', handleDelayed);
      window.visualViewport?.removeEventListener('resize', compute);
    };
  }, []);

  return metrics;
}

/**
 * Dynamically scales a desktop-proportion landscape UI stage to fit cleanly inside
 * any mobile landscape viewport (e.g. 667x375, 740x360, 844x390) with zero scrollbars
 * and full notch safe-area respect.
 */
export const LandscapeFitContainer: React.FC<LandscapeFitContainerProps> = ({
  children,
  minWidth = 1000,
  minHeight = 460,
  className = 'bg-neutral-950',
}) => {
  const safeBoxRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<{
    scale: number;
    logicalWidth: number;
    logicalHeight: number;
    stageMaxHeight?: number;
  }>(() => measureStageLayout(null, minWidth, minHeight));

  useEffect(() => {
    let timerIds: number[] = [];

    const computeLayout = () => {
      const next = measureStageLayout(safeBoxRef.current, minWidth, minHeight);
      setLayout((prev) =>
        Math.abs(prev.scale - next.scale) < 0.001 &&
        prev.logicalWidth === next.logicalWidth &&
        prev.logicalHeight === next.logicalHeight &&
        prev.stageMaxHeight === next.stageMaxHeight
          ? prev
          : next
      );
    };

    const handleRotateOrResize = () => {
      computeLayout();
      timerIds.forEach((id) => window.clearTimeout(id));
      timerIds = [
        window.setTimeout(computeLayout, 60),
        window.setTimeout(computeLayout, 180),
        window.setTimeout(computeLayout, 420),
      ];
    };

    computeLayout();
    const rafId = window.requestAnimationFrame(computeLayout);
    const ro = new ResizeObserver(computeLayout);
    if (safeBoxRef.current) {
      ro.observe(safeBoxRef.current);
    }
    window.addEventListener('resize', handleRotateOrResize);
    window.addEventListener('orientationchange', handleRotateOrResize);
    window.visualViewport?.addEventListener('resize', computeLayout);
    return () => {
      window.cancelAnimationFrame(rafId);
      timerIds.forEach((id) => window.clearTimeout(id));
      ro.disconnect();
      window.removeEventListener('resize', handleRotateOrResize);
      window.removeEventListener('orientationchange', handleRotateOrResize);
      window.visualViewport?.removeEventListener('resize', computeLayout);
    };
  }, [minWidth, minHeight]);

  const effectiveLogicalHeight = layout.stageMaxHeight ?? layout.logicalHeight;

  return (
    <div
      className={`fixed inset-0 w-full h-full overflow-hidden select-none ${className}`}
      style={{
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingRight: 'env(safe-area-inset-right, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        paddingLeft: 'env(safe-area-inset-left, 0px)',
      }}
    >
      <div ref={safeBoxRef} className="relative w-full h-full overflow-hidden">
        <div
          style={
            layout.scale < 0.999
              ? {
                  width: `${layout.logicalWidth}px`,
                  height: `${effectiveLogicalHeight}px`,
                  transform: `scale(${layout.scale})`,
                  transformOrigin: 'top left',
                }
              : layout.stageMaxHeight
              ? {
                  width: '100%',
                  height: `${effectiveLogicalHeight}px`,
                }
              : { width: '100%', height: '100%' }
          }
          className="flex flex-col"
        >
          {children}
        </div>
      </div>
    </div>
  );
};
