import { expect, it } from 'vitest';
import { clampGeometry, resizeGeometry, snapGeometry, snapZone } from './geometry';
it('keeps restored windows and controls inside the desktop after a smaller viewport or taller panel', () => {
  const area = { width: 800, height: 600 };
  expect(clampGeometry({ x: 1400, y: 900, width: 1000, height: 800 }, area, { top: 64, bottom: 48 })).toEqual({ x: 0, y: 64, width: 800, height: 488 });
  expect(clampGeometry({ x: -400, y: -20, width: 400, height: 300 }, area, { top: 64, bottom: 48 })).toEqual({ x: 0, y: 64, width: 400, height: 300 });
});

const area = { width: 1000, height: 700 }, panels = { top: 0, bottom: 44 };
it('resizes from any side while the opposite side stays put', () => {
  const box = { x: 100, y: 100, width: 400, height: 300 };
  expect(resizeGeometry(box, 'nw', -50, -40, area, panels)).toEqual({ x: 50, y: 60, width: 450, height: 340 });
  expect(resizeGeometry(box, 'w', 900, 0, area, panels)).toEqual({ x: 260, y: 100, width: 240, height: 300 });
  expect(resizeGeometry(box, 'se', 9000, 9000, area, panels)).toEqual({ x: 100, y: 100, width: 900, height: 556 });
  expect(resizeGeometry(box, 'n', 0, -900, area, panels)).toEqual({ x: 100, y: 0, width: 400, height: 400 });
});
it('snaps to halves, quarters and full screen at the edges only', () => {
  expect(snapZone({ x: 0, y: 330 }, area, panels)).toBe('left');
  expect(snapZone({ x: 999, y: 650 }, area, panels)).toBe('bottom-right');
  expect(snapZone({ x: 500, y: 0 }, area, panels)).toBe('maximize');
  expect(snapZone({ x: 500, y: 300 }, area, panels)).toBeNull();
  expect(snapGeometry('right', area, panels)).toEqual({ x: 500, y: 0, width: 500, height: 656 });
  expect(snapGeometry('bottom-left', area, panels)).toEqual({ x: 0, y: 328, width: 500, height: 328 });
});
