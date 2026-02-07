/**
 * Authentication Module Tests
 *
 * Tests for cookie parsing and authentication handling
 */

import { describe, test, expect } from 'bun:test';
import {
  parseCookieString,
  parseCookieJSON,
  parseCookies,
  validateLinkedInCookies,
  getCookieByName,
  maskCookiesForLogging,
  type Cookie,
} from '../src/auth/cookieParser';

describe('Cookie Parser', () => {
  describe('parseCookieString', () => {
    test('should parse valid semicolon-separated cookie string', () => {
      const cookieString = 'li_at=AQEDARxxx; JSESSIONID=ajax:xxx';
      const cookies = parseCookieString(cookieString);

      expect(cookies).toHaveLength(2);
      expect(cookies[0].name).toBe('li_at');
      expect(cookies[0].value).toBe('AQEDARxxx');
      expect(cookies[1].name).toBe('JSESSIONID');
      expect(cookies[1].value).toBe('ajax:xxx');
    });

    test('should handle quoted cookie values', () => {
      const cookieString = 'bcookie="v=2&test123"';
      const cookies = parseCookieString(cookieString);

      expect(cookies).toHaveLength(1);
      expect(cookies[0].name).toBe('bcookie');
      expect(cookies[0].value).toBe('v=2&test123');
    });

    test('should set default LinkedIn cookie properties', () => {
      const cookieString = 'li_at=test';
      const cookies = parseCookieString(cookieString);

      expect(cookies[0].domain).toBe('.linkedin.com');
      expect(cookies[0].path).toBe('/');
      expect(cookies[0].secure).toBe(true);
      expect(cookies[0].httpOnly).toBe(true);
      expect(cookies[0].sameSite).toBe('None');
    });

    test('should throw error for empty string', () => {
      expect(() => parseCookieString('')).toThrow('Cookie string cannot be empty');
    });

    test('should throw error for string with no valid cookies', () => {
      expect(() => parseCookieString('invalid')).toThrow('No valid cookies found');
    });

    test('should skip invalid cookie pairs', () => {
      const cookieString = 'li_at=xxx; ; invalid; JSESSIONID=yyy';
      const cookies = parseCookieString(cookieString);

      expect(cookies).toHaveLength(2);
      expect(cookies[0].name).toBe('li_at');
      expect(cookies[1].name).toBe('JSESSIONID');
    });
  });

  describe('parseCookieJSON', () => {
    test('should parse valid JSON cookie array', () => {
      const jsonString = JSON.stringify([
        { name: 'li_at', value: 'xxx', domain: '.linkedin.com' },
        { name: 'JSESSIONID', value: 'yyy' },
      ]);
      const cookies = parseCookieJSON(jsonString);

      expect(cookies).toHaveLength(2);
      expect(cookies[0].name).toBe('li_at');
      expect(cookies[0].value).toBe('xxx');
    });

    test('should apply default values for missing properties', () => {
      const jsonString = JSON.stringify([
        { name: 'test', value: 'value' },
      ]);
      const cookies = parseCookieJSON(jsonString);

      expect(cookies[0].domain).toBe('.linkedin.com');
      expect(cookies[0].path).toBe('/');
      expect(cookies[0].secure).toBe(true);
    });

    test('should throw error for invalid JSON', () => {
      expect(() => parseCookieJSON('not json')).toThrow('Invalid JSON format');
    });

    test('should throw error for non-array JSON', () => {
      const jsonString = JSON.stringify({ name: 'test' });
      expect(() => parseCookieJSON(jsonString)).toThrow('must be an array');
    });

    test('should skip cookies without name or value', () => {
      const jsonString = JSON.stringify([
        { name: 'valid', value: 'xxx' },
        { name: 'invalid' }, // missing value
        { value: 'yyy' }, // missing name
      ]);
      const cookies = parseCookieJSON(jsonString);

      expect(cookies).toHaveLength(1);
      expect(cookies[0].name).toBe('valid');
    });
  });

  describe('parseCookies (auto-detect)', () => {
    test('should parse JSON format when starts with [', () => {
      const jsonString = JSON.stringify([
        { name: 'li_at', value: 'xxx' },
      ]);
      const cookies = parseCookies(jsonString);

      expect(cookies).toHaveLength(1);
      expect(cookies[0].name).toBe('li_at');
    });

    test('should parse string format when not JSON', () => {
      const cookieString = 'li_at=xxx; JSESSIONID=yyy';
      const cookies = parseCookies(cookieString);

      expect(cookies).toHaveLength(2);
    });

    test('should fallback to string format if JSON parsing fails', () => {
      const cookieString = '[invalid json but has equals] li_at=xxx';
      // This should attempt JSON, fail, then try string format
      const cookies = parseCookies(cookieString);

      expect(cookies.length).toBeGreaterThan(0);
    });

    test('should throw error for empty input', () => {
      expect(() => parseCookies('')).toThrow('Cookie input cannot be empty');
    });
  });

  describe('validateLinkedInCookies', () => {
    test('should return true when li_at cookie is present', () => {
      const cookies: Cookie[] = [
        {
          name: 'li_at',
          value: 'xxx',
          domain: '.linkedin.com',
          path: '/',
          secure: true,
        },
      ];

      expect(validateLinkedInCookies(cookies)).toBe(true);
    });

    test('should return false when li_at cookie is missing', () => {
      const cookies: Cookie[] = [
        {
          name: 'JSESSIONID',
          value: 'xxx',
          domain: '.linkedin.com',
          path: '/',
          secure: true,
        },
      ];

      expect(validateLinkedInCookies(cookies)).toBe(false);
    });

    test('should return true when li_at is present with other cookies', () => {
      const cookies: Cookie[] = [
        { name: 'JSESSIONID', value: 'xxx', domain: '.linkedin.com', path: '/', secure: true },
        { name: 'li_at', value: 'yyy', domain: '.linkedin.com', path: '/', secure: true },
        { name: 'bcookie', value: 'zzz', domain: '.linkedin.com', path: '/', secure: true },
      ];

      expect(validateLinkedInCookies(cookies)).toBe(true);
    });
  });

  describe('getCookieByName', () => {
    const cookies: Cookie[] = [
      { name: 'cookie1', value: 'value1', domain: '.test.com', path: '/', secure: true },
      { name: 'cookie2', value: 'value2', domain: '.test.com', path: '/', secure: true },
    ];

    test('should find cookie by name', () => {
      const cookie = getCookieByName(cookies, 'cookie1');
      expect(cookie).toBeDefined();
      expect(cookie?.value).toBe('value1');
    });

    test('should return undefined for non-existent cookie', () => {
      const cookie = getCookieByName(cookies, 'nonexistent');
      expect(cookie).toBeUndefined();
    });
  });

  describe('maskCookiesForLogging', () => {
    test('should mask long cookie values', () => {
      const cookies: Cookie[] = [
        {
          name: 'li_at',
          value: 'AQEDARxxxxxxxxxxxxxxxxxx1234',
          domain: '.linkedin.com',
          path: '/',
          secure: true,
        },
      ];

      const masked = maskCookiesForLogging(cookies);
      expect(masked[0].value).toBe('AQED...1234');
      expect(masked[0].value).not.toContain('xxxxxxxx');
    });

    test('should mask short cookie values', () => {
      const cookies: Cookie[] = [
        {
          name: 'test',
          value: 'short',
          domain: '.test.com',
          path: '/',
          secure: true,
        },
      ];

      const masked = maskCookiesForLogging(cookies);
      expect(masked[0].value).toBe('***');
    });

    test('should preserve cookie names', () => {
      const cookies: Cookie[] = [
        {
          name: 'li_at',
          value: 'longvalue123456789',
          domain: '.linkedin.com',
          path: '/',
          secure: true,
        },
      ];

      const masked = maskCookiesForLogging(cookies);
      expect(masked[0].name).toBe('li_at');
    });
  });
});

describe('Cookie Parser Integration', () => {
  test('should handle real LinkedIn cookie string', () => {
    const realCookieString =
      'li_at=AQEDARxxxxxxxx; JSESSIONID=ajax:xxxxxxxx; li_a=AQJ2PTExxxxxxxxx; bcookie="v=2&xxxxxxxxx"; bscookie="v=1&xxxxxxxxx"';

    const cookies = parseCookies(realCookieString);

    expect(cookies.length).toBeGreaterThanOrEqual(5);
    expect(validateLinkedInCookies(cookies)).toBe(true);

    const liAtCookie = getCookieByName(cookies, 'li_at');
    expect(liAtCookie).toBeDefined();
    expect(liAtCookie?.domain).toBe('.linkedin.com');
  });

  test('should handle real LinkedIn cookie JSON', () => {
    const realCookieJSON = JSON.stringify([
      {
        name: 'li_at',
        value: 'AQEDARxxxxxxxx',
        domain: '.linkedin.com',
        path: '/',
        expires: 1735689600,
        httpOnly: true,
        secure: true,
      },
      {
        name: 'JSESSIONID',
        value: 'ajax:xxxxxxxx',
        domain: '.www.linkedin.com',
        path: '/',
        httpOnly: true,
        secure: true,
      },
    ]);

    const cookies = parseCookies(realCookieJSON);

    expect(cookies.length).toBe(2);
    expect(validateLinkedInCookies(cookies)).toBe(true);
  });
});
