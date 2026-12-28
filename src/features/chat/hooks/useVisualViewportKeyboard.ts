import { useEffect } from 'react';

/**
 * Sincroniza la variable CSS `--kb-inset` con el teclado virtual en iOS Safari y Android.
 * Usa `window.visualViewport` (resize + scroll) dentro de requestAnimationFrame y
 * restaura `--kb-inset: 0px` al desmontar.
 */
export function useVisualViewportKeyboard(enabled = true) {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    const root = document.documentElement;
    const vv = window.visualViewport;
    if (!vv) {
      root.style.setProperty('--kb-inset', '0px');
      return;
    }

    let rafId: number | null = null;

    const updateInset = () => {
      rafId = null;
      const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      root.style.setProperty('--kb-inset', `${inset}px`);
    };

    const scheduleUpdate = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      rafId = requestAnimationFrame(updateInset);
    };

    scheduleUpdate();
    vv.addEventListener('resize', scheduleUpdate);
    vv.addEventListener('scroll', scheduleUpdate);
    window.addEventListener('resize', scheduleUpdate);

    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      vv.removeEventListener('resize', scheduleUpdate);
      vv.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      root.style.setProperty('--kb-inset', '0px');
    };
  }, [enabled]);
}
