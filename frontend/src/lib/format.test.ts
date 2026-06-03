import { describe, it, expect } from 'vitest';
import { toWaNumber, fmtMoney, getFinancialYear, fmtBytes } from './format';

describe('toWaNumber', () => {
  it('adds 91 to a bare 10-digit number', () => {
    expect(toWaNumber('9876543210')).toBe('919876543210');
  });
  it('strips spaces/symbols and keeps existing 91', () => {
    expect(toWaNumber('+91 98765 43210')).toBe('919876543210');
    expect(toWaNumber('91-98765-43210')).toBe('919876543210');
  });
  it('returns empty for empty input', () => {
    expect(toWaNumber('')).toBe('');
  });
});

describe('fmtMoney', () => {
  it('compacts lakh/crore/thousand', () => {
    expect(fmtMoney(150000)).toBe('₹1.5L');
    expect(fmtMoney(12000)).toBe('₹12K');
    expect(fmtMoney(12000000)).toBe('₹1.2Cr');
    expect(fmtMoney(450)).toBe('₹450');
  });
});

describe('getFinancialYear', () => {
  it('April onward maps to FY starting that year', () => {
    expect(getFinancialYear('2026-04-01')).toBe('2026-27');
  });
  it('Jan–Mar maps to FY starting previous year', () => {
    expect(getFinancialYear('2026-03-31')).toBe('2025-26');
  });
});

describe('fmtBytes', () => {
  it('formats common sizes', () => {
    expect(fmtBytes(0)).toBe('—');
    expect(fmtBytes(900)).toBe('900 B');
    expect(fmtBytes(2048)).toBe('2.0 KB');
    expect(fmtBytes(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});
