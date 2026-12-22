import { describe, expect, it } from 'vitest';
import { clampZoom, focalScroll, nextZoom, normalizeWheelDelta, parseZoomSetting, wheelZoom } from '../../src/core/zoom';

describe('clampZoom', () => {
  it('keeps the percent within 10..200', () => {
    expect(clampZoom(5)).toBe(10);
    expect(clampZoom(500)).toBe(200);
    expect(clampZoom(80)).toBe(80);
  });
});

describe('nextZoom', () => {
  it('moves to the next step strictly above or below', () => {
    expect(nextZoom(34.5, 1)).toBe(50);
    expect(nextZoom(34.5, -1)).toBe(33);
    expect(nextZoom(100, 1)).toBe(125);
    expect(nextZoom(100, -1)).toBe(75);
  });
  it('stays at the ends', () => {
    expect(nextZoom(200, 1)).toBe(200);
    expect(nextZoom(10, -1)).toBe(10);
  });
  it('never raises the zoom when zooming out from below the minimum (small Fit)', () => {
    expect(nextZoom(9, -1)).toBe(9);
    expect(nextZoom(9, 1)).toBe(10);
  });
});

describe('wheelZoom', () => {
  it('zooms in on negative deltaY and out on positive', () => {
    expect(wheelZoom(100, -100)).toBeGreaterThan(100);
    expect(wheelZoom(100, 100)).toBeLessThan(100);
  });
  it('clamps', () => {
    expect(wheelZoom(190, -1000)).toBe(200);
    expect(wheelZoom(12, 1000)).toBe(10);
    expect(wheelZoom(9, 100)).toBe(9);
  });
});

describe('focalScroll', () => {
  it('keeps the content point under the pointer', () => {
    expect(focalScroll({ scrollLeft: 0, scrollTop: 0, pointerX: 100, pointerY: 100, oldScale: 0.5, newScale: 1 })).toEqual({
      scrollLeft: 100,
      scrollTop: 100,
    });
  });
  it('accounts for existing scroll', () => {
    expect(focalScroll({ scrollLeft: 50, scrollTop: 20, pointerX: 100, pointerY: 40, oldScale: 1, newScale: 2 })).toEqual({
      scrollLeft: 200,
      scrollTop: 80,
    });
  });
});

describe('parseZoomSetting', () => {
  it('parses fit, numbers and garbage', () => {
    expect(parseZoomSetting('fit')).toBe('fit');
    expect(parseZoomSetting('all')).toBe('all');
    expect(parseZoomSetting('150')).toBe(150);
    expect(parseZoomSetting('900')).toBe(200);
    expect(parseZoomSetting('abc')).toBe('fit');
    expect(parseZoomSetting(null)).toBe('fit');
  });
});

describe('normalizeWheelDelta', () => {
  it('converts lines and pages to pixels', () => {
    expect(normalizeWheelDelta(3, 0)).toBe(3);
    expect(normalizeWheelDelta(3, 1)).toBe(48);
    expect(normalizeWheelDelta(1, 2)).toBe(400);
  });
});

describe('parseZoomSetting defaults', () => {
  it('is Fit for nothing stored or garbage', () => {
    expect(parseZoomSetting(null)).toBe('fit');
    expect(parseZoomSetting('abc')).toBe('fit');
  });
});
