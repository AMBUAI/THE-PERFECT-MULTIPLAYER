import React, { useEffect, useRef, useState } from 'react';

interface LandscapeFitContainerProps {
  children: React.ReactNode;
  minWidth?: number;
  minHeight?: number;
  className?: string;
}

/**
 * Dynamically scales a desktop-proportion landscape UI stage to fit cleanly inside
 * any mobile landscape viewport (e.g. 667x375, 844x390) with zero vertical or horizontal scrollbars
 * and full notch safe-area respect.
 */
export const LandscapeFitContainer: React.FC<LandscapeFitContainerProps> = ({
  children,
  minWidth = 1180,
  minHeight = 720,
  className = 'bg-neutral-950',
}) => {
  const safeBoxRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<{
    scale: number;
    logicalWidth: number;
    logicalHeight: number;
  }>({
    scale: 1,
    logicalWidth: minWidth,
    logicalHeight: minHeight,
  });

  useEffect(() => {
    const computeLayout = () => {
      const el = safeBoxRef.current;
      const w = el?.clientWidth || window.innerWidth;
      const h = el?.clientHeight || window.innerHeight;
      if (w <= 0 || h <= 0) return;

      if (w >= minWidth && h >= minHeight) {
        setLayout({ scale: 1, logicalWidth: w, logicalHeight: h });
      } else {
        const scale = Math.max(0.25, Math.min(w / minWidth, h / minHeight));
        setLayout({
          scale,
          logicalWidth: Math.round(w / scale),
          logicalHeight: Math.round(h / scale),
        });
      }
    };

    computeLayout();
    const ro = new ResizeObserver(computeLayout);
    if (safeBoxRef.current) {
      ro.observe(safeBoxRef.current);
    }
    window.addEventListener('resize', computeLayout);
    window.addEventListener('orientationchange', computeLayout);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', computeLayout);
      window.removeEventListener('orientationchange', computeLayout);
    };
  }, [minWidth, minHeight]);

  return (
    <div
      className={`fixed inset-0 w-[100dvw] h-[100dvh] overflow-hidden select-none ${className}`}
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
                  height: `${layout.logicalHeight}px`,
                  transform: `scale(${layout.scale})`,
                  transformOrigin: 'top left',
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
