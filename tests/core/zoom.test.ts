import { describe, expect, it } from 'vitest';
import { anchorScrollDelta, clampZoom, isTrackpadScroll, nextZoom, panMargin, PAN_KEEP_PX, normalizeWheelDelta, parseZoomSetting, wheelZoom, zoomBy } from '../../src/core/zoom';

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
  it('zooms about 10% per mouse notch', () => {
    expect(wheelZoom(100, -100)).toBeCloseTo(110, 5);
    expect(wheelZoom(110, 100)).toBeCloseTo(100, 5);
  });
  it('a notch in then out returns to the start', () => {
    expect(wheelZoom(wheelZoom(80, -100), 100)).toBeCloseTo(80, 5);
  });
  it('a pinch follows the fingers: small deltas, more zoom per px', () => {
    expect(wheelZoom(100, -10, true)).toBeCloseTo(100 * Math.exp(0.1), 5);
    expect(wheelZoom(100, -10, true)).toBeGreaterThan(wheelZoom(100, -10));
  });
  it('caps a single huge delta', () => {
    expect(wheelZoom(100, -5000)).toBeCloseTo(wheelZoom(100, -300), 5);
  });
  it('clamps', () => {
    expect(wheelZoom(190, -1000)).toBe(200);
    expect(wheelZoom(12, 1000)).toBe(10);
    expect(wheelZoom(9, 100)).toBe(9);
  });
});

describe('zoomBy', () => {
  it('multiplies within the limits', () => {
    expect(zoomBy(50, 2)).toBe(100);
    expect(zoomBy(150, 2)).toBe(200);
    expect(zoomBy(15, 0.5)).toBe(10);
  });
  it('never zooms in when zooming out from below the minimum', () => {
    expect(zoomBy(8, 0.9)).toBe(8);
    expect(zoomBy(8, 1.1)).toBe(10);
  });
});

describe('isTrackpadScroll', () => {
  it('a mouse notch is not a trackpad', () => {
    expect(isTrackpadScroll({ deltaX: 0, deltaY: 100, deltaMode: 0 })).toBe(false);
    expect(isTrackpadScroll({ deltaX: 0, deltaY: -120, deltaMode: 0 })).toBe(false);
    expect(isTrackpadScroll({ deltaX: 0, deltaY: 3, deltaMode: 1 })).toBe(false); // Firefox lines
    expect(isTrackpadScroll({ deltaX: 0.5, deltaY: 1, deltaMode: 2 })).toBe(false); // pages
  });
  it('sideways, fractional or tiny pixel deltas are a trackpad', () => {
    expect(isTrackpadScroll({ deltaX: 4, deltaY: 0, deltaMode: 0 })).toBe(true);
    expect(isTrackpadScroll({ deltaX: 0, deltaY: 12.5, deltaMode: 0 })).toBe(true);
    expect(isTrackpadScroll({ deltaX: 0, deltaY: -3, deltaMode: 0 })).toBe(true);
  });
});

describe('anchorScrollDelta', () => {
  it('keeps the content point under the pointer', () => {
    // Content edge at 0, pointer at 100, scale 0.5 -> 1: the point at 200 unscaled moves to 200; scroll 100 more.
    expect(anchorScrollDelta({ pointer: 100, before: 0, after: 0, oldScale: 0.5, newScale: 1 })).toBe(100);
  });
  it('accounts for the content edge moving (scroll or centring margins)', () => {
    // Edge at -50 (scrolled), pointer at 100: local = 150; at scale 2 the point sits at -50 + 300 = 250 -> scroll 150 more.
    expect(anchorScrollDelta({ pointer: 100, before: -50, after: -50, oldScale: 1, newScale: 2 })).toBe(150);
    // A centring margin that shrinks from 200 to 40 moves the edge left; less scroll is needed.
    expect(anchorScrollDelta({ pointer: 300, before: 200, after: 40, oldScale: 0.5, newScale: 1 })).toBe(-60);
  });
  it('is the inverse when zooming back out', () => {
    const d = anchorScrollDelta({ pointer: 120, before: 10, after: 10, oldScale: 1, newScale: 1.5 });
    expect(anchorScrollDelta({ pointer: 120, before: 10 - d, after: 10 - d, oldScale: 1.5, newScale: 1 })).toBeCloseTo(-d, 9);
  });
  it('zero change keeps the scroll', () => {
    expect(anchorScrollDelta({ pointer: 77, before: 12, after: 12, oldScale: 0.8, newScale: 0.8 })).toBe(0);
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

describe('panMargin', () => {
  it('leaves PAN_KEEP_PX of the sheet in view at the far edge', () => {
    expect(panMargin(1000, 2000)).toBe(1000 - PAN_KEEP_PX);
    expect(panMargin(1000, 300)).toBe(1000 - PAN_KEEP_PX);
  });
  it('a sheet narrower than the keep strip can go almost all the way', () => {
    expect(panMargin(1000, 30)).toBe(970);
  });
  it('is never below the centring margin or zero', () => {
    expect(panMargin(100, 10)).toBeGreaterThanOrEqual((100 - 10) / 2);
    expect(panMargin(0, 0)).toBe(0);
  });
});
