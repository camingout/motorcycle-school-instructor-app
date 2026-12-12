import { canCreatePersonalLessons } from '../personalContext';

describe('canCreatePersonalLessons', () => {
  it('allows the personal workspace without a connected school', () => {
    expect(canCreatePersonalLessons()).toBe(true);
  });

  it('keeps personal lesson creation available with a school membership', () => {
    expect(canCreatePersonalLessons([{ organizationType: 'school' }])).toBe(true);
  });

  it('keeps personal lesson creation available with personal and school memberships together', () => {
    expect(canCreatePersonalLessons([
      { organizationType: 'private_instructor' },
      { organizationType: 'school' },
    ])).toBe(true);
  });

  it('does not infer personal-workspace access from organization type', () => {
    expect(canCreatePersonalLessons([{ organizationType: 'private_instructor' }])).toBe(true);
    expect(canCreatePersonalLessons([{ organizationType: 'other' }])).toBe(true);
  });
});
