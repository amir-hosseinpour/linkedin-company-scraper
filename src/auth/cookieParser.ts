/**
 * Cookie Parser Module
 *
 * Parses LinkedIn cookies from string or JSON format into Playwright-compatible
 * cookie objects. Handles various cookie formats including semicolon-separated
 * strings and JSON arrays.
 */

export interface Cookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  expires?: number;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: 'Strict' | 'Lax' | 'None';
}

/**
 * Parse cookie string into Playwright cookie format
 * Handles semicolon-separated cookie strings (e.g., from browser export)
 *
 * @param cookieString - Semicolon-separated cookie string
 * @returns Array of parsed cookies in Playwright format
 * @throws Error if cookie string is invalid or empty
 *
 * @example
 * const cookies = parseCookieString('li_at=AQEDARxxx; JSESSIONID=ajax:xxx');
 * // Returns: [{ name: 'li_at', value: 'AQEDARxxx', ... }, ...]
 */
export function parseCookieString(cookieString: string): Cookie[] {
  if (!cookieString || cookieString.trim().length === 0) {
    throw new Error('Cookie string cannot be empty');
  }

  const cookies: Cookie[] = [];

  // Split by semicolon to get individual cookies
  const cookiePairs = cookieString.split(';').map(c => c.trim());

  for (const pair of cookiePairs) {
    if (!pair || pair.length === 0) {
      continue;
    }

    // Find first equals sign to split name and value
    const equalsIndex = pair.indexOf('=');
    if (equalsIndex === -1) {
      // Skip invalid cookie pairs without equals sign
      continue;
    }

    const name = pair.substring(0, equalsIndex).trim();
    let value = pair.substring(equalsIndex + 1).trim();

    // Skip if name is empty
    if (!name) {
      continue;
    }

    // Remove surrounding quotes if present
    if (value.startsWith('"') && value.endsWith('"')) {
      value = value.slice(1, -1);
    }

    // Create cookie object with LinkedIn-accurate defaults
    // LinkedIn sets li_at and JSESSIONID as httpOnly, sameSite: 'None'
    const isAuthCookie = ['li_at', 'JSESSIONID', 'bscookie'].includes(name);

    cookies.push({
      name,
      value,
      domain: '.linkedin.com',
      path: '/',
      secure: true,
      httpOnly: isAuthCookie,
      sameSite: 'None',
    });
  }

  if (cookies.length === 0) {
    throw new Error('No valid cookies found in cookie string');
  }

  return cookies;
}

/**
 * Parse cookies from JSON format
 * Handles JSON arrays of cookie objects (e.g., from browser extensions)
 *
 * @param jsonString - JSON string containing array of cookie objects
 * @returns Array of parsed cookies in Playwright format
 * @throws Error if JSON is invalid or doesn't contain valid cookies
 *
 * @example
 * const cookies = parseCookieJSON('[{"name":"li_at","value":"xxx","domain":".linkedin.com"}]');
 */
export function parseCookieJSON(jsonString: string): Cookie[] {
  if (!jsonString || jsonString.trim().length === 0) {
    throw new Error('Cookie JSON string cannot be empty');
  }

  let parsed: any;
  try {
    parsed = JSON.parse(jsonString);
  } catch (error) {
    throw new Error(`Invalid JSON format: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }

  if (!Array.isArray(parsed)) {
    throw new Error('Cookie JSON must be an array of cookie objects');
  }

  const cookies: Cookie[] = [];

  for (const cookieObj of parsed) {
    if (!cookieObj.name || !cookieObj.value) {
      continue; // Skip invalid cookie objects
    }

    cookies.push({
      name: cookieObj.name,
      value: cookieObj.value,
      domain: cookieObj.domain || '.linkedin.com',
      path: cookieObj.path || '/',
      expires: cookieObj.expires || cookieObj.expirationDate,
      httpOnly: cookieObj.httpOnly ?? false,
      secure: cookieObj.secure ?? true,
      sameSite: cookieObj.sameSite || 'None',
    });
  }

  if (cookies.length === 0) {
    throw new Error('No valid cookies found in JSON');
  }

  return cookies;
}

/**
 * Auto-detect cookie format and parse accordingly
 * Attempts to parse as JSON first, falls back to string format
 *
 * @param cookieInput - Cookie string in either JSON or semicolon-separated format
 * @returns Array of parsed cookies in Playwright format
 * @throws Error if unable to parse in any format
 *
 * @example
 * // Works with both formats
 * const cookies1 = parseCookies('li_at=xxx; JSESSIONID=yyy');
 * const cookies2 = parseCookies('[{"name":"li_at","value":"xxx"}]');
 */
export function parseCookies(cookieInput: string): Cookie[] {
  if (!cookieInput || cookieInput.trim().length === 0) {
    throw new Error('Cookie input cannot be empty');
  }

  // Try JSON format first (starts with [ or {)
  const trimmed = cookieInput.trim();
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      return parseCookieJSON(cookieInput);
    } catch (error) {
      // If JSON parsing fails, try string format as fallback
      console.warn('JSON parsing failed, attempting string format:', error);
    }
  }

  // Parse as semicolon-separated string
  return parseCookieString(cookieInput);
}

/**
 * Validate that required LinkedIn cookies are present
 * LinkedIn requires at minimum the 'li_at' authentication cookie
 *
 * @param cookies - Array of parsed cookies
 * @returns True if required cookies are present, false otherwise
 */
export function validateLinkedInCookies(cookies: Cookie[]): boolean {
  // LinkedIn requires at minimum the 'li_at' authentication token
  const requiredCookies = ['li_at'];

  const cookieNames = new Set(cookies.map(c => c.name));

  for (const required of requiredCookies) {
    if (!cookieNames.has(required)) {
      console.error(`Missing required LinkedIn cookie: ${required}`);
      return false;
    }
  }

  return true;
}

/**
 * Extract specific cookie by name
 *
 * @param cookies - Array of cookies
 * @param name - Name of cookie to find
 * @returns Cookie object if found, undefined otherwise
 */
export function getCookieByName(cookies: Cookie[], name: string): Cookie | undefined {
  return cookies.find(c => c.name === name);
}

/**
 * Mask sensitive cookie values for logging
 * Shows only first and last 4 characters of cookie value
 *
 * @param cookies - Array of cookies to mask
 * @returns Array of cookies with masked values
 */
export function maskCookiesForLogging(cookies: Cookie[]): Array<{ name: string; value: string }> {
  return cookies.map(cookie => ({
    name: cookie.name,
    value: cookie.value.length > 8
      ? `${cookie.value.substring(0, 4)}...${cookie.value.substring(cookie.value.length - 4)}`
      : '***',
  }));
}
