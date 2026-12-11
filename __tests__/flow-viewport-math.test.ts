import { centeredOffset, fitScale, panLimit } from '../src/features/flow/canvas/viewport';

const content = { width: 2151.31, height: 501 };
const phone = { width: 390, height: 560 };

describe('viewport math', () => {
  it('fits the whole content inside the viewport', () => {
    const scale = fitScale(content, phone);
    expect(scale).toBeCloseTo(390 / 2151.31, 6);
    expect(content.width * scale).toBeCloseTo(390, 4);
    expect(content.height * scale).toBeLessThanOrEqual(560);
  });

  it('cannot pan while the content is narrower than the viewport on that axis', () => {
    const scale = fitScale(content, phone);
    expect(panLimit(content.width, phone.width, scale)).toBe(0);
    expect(panLimit(content.height, phone.height, scale)).toBe(0);
  });

  it('lets 100% reach both edges of a wide diagram', () => {
    const limit = panLimit(content.width, phone.width, 1);
    expect(limit).toBeCloseTo((2151.31 - 390) / 2, 6);
    expect(phone.width / 2 - content.width / 2 - limit).toBeCloseTo(phone.width - content.width, 5);
    expect(phone.width / 2 + content.width / 2 - limit).toBeCloseTo(phone.width, 5);
  });

  it('centers the content when it is smaller than the viewport', () => {
    expect(centeredOffset(200, 390)).toBe(95);
    expect(centeredOffset(2151.31, 390)).toBeCloseTo(-880.655, 3);
  });
});
