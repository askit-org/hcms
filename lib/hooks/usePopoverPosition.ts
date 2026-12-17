'use client';

import { useCallback, useLayoutEffect, useEffect, useRef } from 'react';

interface UsePopoverPositionOptions {
  open: boolean;
  onClose: () => void;
  preferredWidth?: number;
  minSpaceBeforeFlip?: number;
  maxHeightCap?: number;
  align?: 'left' | 'right';
}

/**
 * Positions a fixed portal popover next to its trigger element before first paint
 * (single layout read, zero extra React re-renders) and throttles scroll/resize
 * repositioning with requestAnimationFrame.
 */
export function usePopoverPosition({
  open,
  onClose,
  preferredWidth = 340,
  minSpaceBeforeFlip = 340,
  maxHeightCap = 500,
  align = 'left',
}: UsePopoverPositionOptions) {
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const applyPosition = useCallback(() => {
    const trigger = triggerRef.current;
    const popover = popoverRef.current;
    if (!trigger || !popover) return;

    const rect = trigger.getBoundingClientRect();
    const vv = window.visualViewport;
    const vw = vv?.width ?? window.innerWidth;
    const vh = vv?.height ?? window.innerHeight;
    const vOffsetTop = vv?.offsetTop ?? 0;

    const popoverWidth = Math.min(preferredWidth, vw - 24);
    const spaceBelow = vOffsetTop + vh - rect.bottom - 12;
    const spaceAbove = rect.top - vOffsetTop - 12;
    const openUpward = spaceBelow < minSpaceBeforeFlip && spaceAbove > spaceBelow;
    const idealLeft = align === 'right' ? rect.right - popoverWidth : rect.left;
    const left = Math.max(12, Math.min(idealLeft, vw - popoverWidth - 12));

    const style = popover.style;
    style.position = 'fixed';
    style.left = `${left}px`;
    style.width = `${popoverWidth}px`;
    style.overflowY = 'auto';
    style.zIndex = '1000080';

    if (openUpward) {
      style.top = 'auto';
      style.bottom = `${window.innerHeight - rect.top + 6}px`;
      style.maxHeight = `${Math.max(200, Math.min(maxHeightCap, spaceAbove))}px`;
    } else {
      style.bottom = 'auto';
      style.top = `${rect.bottom + 6}px`;
      style.maxHeight = `${Math.max(200, Math.min(maxHeightCap, spaceBelow))}px`;
    }
  }, [preferredWidth, minSpaceBeforeFlip, maxHeightCap, align]);

  useLayoutEffect(() => {
    if (!open) return;
    applyPosition();
  }, [open, applyPosition]);

  useEffect(() => {
    if (!open) return;

    let rafId = 0;
    const scheduleReposition = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        applyPosition();
      });
    };

    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (
        containerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      onClose();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };

    const vv = window.visualViewport;
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside, { passive: true });
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('scroll', scheduleReposition, { capture: true, passive: true });
    window.addEventListener('resize', scheduleReposition, { passive: true });
    vv?.addEventListener('resize', scheduleReposition);
    vv?.addEventListener('scroll', scheduleReposition);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('scroll', scheduleReposition, true);
      window.removeEventListener('resize', scheduleReposition);
      vv?.removeEventListener('resize', scheduleReposition);
      vv?.removeEventListener('scroll', scheduleReposition);
    };
  }, [open, onClose, applyPosition]);

  return { containerRef, triggerRef, popoverRef };
}
