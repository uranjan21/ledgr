import { describe, it, expect } from 'vitest';
import { firstNameOf } from './name';

describe('firstNameOf', () => {
  it('strips a leading honorific', () => {
    expect(firstNameOf('CA Rajesh Sharma')).toBe('Rajesh');
    expect(firstNameOf('Adv. Amit Verma')).toBe('Amit');
    expect(firstNameOf('Dr Priya')).toBe('Priya');
  });

  it('keeps the first name when there is no honorific', () => {
    expect(firstNameOf('Priya Mehta')).toBe('Priya');
    expect(firstNameOf('Ananya')).toBe('Ananya');
  });

  it('falls back when empty or honorific-only', () => {
    expect(firstNameOf('', 'there')).toBe('there');
    expect(firstNameOf(null, 'there')).toBe('there');
    expect(firstNameOf(undefined)).toBe('');
  });

  it('is case-insensitive about honorifics', () => {
    expect(firstNameOf('ca rajesh')).toBe('rajesh');
  });
});
