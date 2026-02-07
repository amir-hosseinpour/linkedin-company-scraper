/**
 * Authentication Handler Module
 *
 * Manages LinkedIn authentication via session cookies. Handles cookie injection
 * into Playwright browser context and validates authentication status by checking
 * for LinkedIn login indicators.
 */

import type { BrowserContext, Page } from 'playwright';
import {
  parseCookies,
  validateLinkedInCookies,
  maskCookiesForLogging,
  type Cookie,
} from './cookieParser';

export interface AuthConfig {
  cookieString: string;
  validateOnLoad?: boolean;
  retryAttempts?: number;
}

export class AuthenticationError extends Error {
  constructor(message: string, public code: string) {
    super(message);
    this.name = 'AuthenticationError';
  }
}

/**
 * Authentication Handler
 *
 * Manages LinkedIn authentication through cookie-based session injection.
 * Validates authentication status and provides clear error messages for
 * common authentication issues.
 */
export class AuthHandler {
  private cookies: Cookie[] = [];
  private isAuthenticated: boolean = false;

  /**
   * Load and parse cookies from configuration
   *
   * @param cookieString - Cookie string from environment or configuration
   * @throws AuthenticationError if cookies are invalid or missing required values
   */
  loadCookies(cookieString: string): void {
    if (!cookieString || cookieString.trim().length === 0) {
      throw new AuthenticationError(
        'LinkedIn cookies are required. Please set LINKEDIN_COOKIES in your .env file.\n' +
        'See documentation for cookie extraction instructions.',
        'MISSING_COOKIES'
      );
    }

    try {
      this.cookies = parseCookies(cookieString);
    } catch (error) {
      throw new AuthenticationError(
        `Invalid cookie format: ${error instanceof Error ? error.message : 'Unknown error'}\n` +
        'Expected format: "li_at=xxx; JSESSIONID=yyy; ..." or JSON array\n' +
        'Example: LINKEDIN_COOKIES="li_at=AQEDARxxx; JSESSIONID=ajax:xxx"',
        'INVALID_COOKIE_FORMAT'
      );
    }

    // Validate that required LinkedIn cookies are present
    if (!validateLinkedInCookies(this.cookies)) {
      throw new AuthenticationError(
        'Missing required LinkedIn authentication cookie (li_at).\n' +
        'Please ensure you copied all cookies from a logged-in LinkedIn session.\n' +
        'The li_at cookie is the primary authentication token.',
        'MISSING_REQUIRED_COOKIES'
      );
    }

    console.log(`Loaded ${this.cookies.length} cookies for LinkedIn authentication`);
    console.log('Cookie summary:', maskCookiesForLogging(this.cookies));
  }

  /**
   * Get loaded cookies
   *
   * @returns Array of loaded cookies
   */
  getCookies(): Cookie[] {
    return this.cookies;
  }

  /**
   * Inject cookies into Playwright browser context
   *
   * Must be called before navigating to LinkedIn pages to ensure cookies
   * are present when making requests.
   *
   * @param context - Playwright browser context
   * @throws AuthenticationError if cookies haven't been loaded
   */
  async injectCookies(context: BrowserContext): Promise<void> {
    if (this.cookies.length === 0) {
      throw new AuthenticationError(
        'No cookies loaded. Call loadCookies() before injectCookies().',
        'NO_COOKIES_LOADED'
      );
    }

    try {
      await context.addCookies(this.cookies);
      console.log(`Successfully injected ${this.cookies.length} cookies into browser context`);
    } catch (error) {
      throw new AuthenticationError(
        `Failed to inject cookies: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'COOKIE_INJECTION_FAILED'
      );
    }
  }

  /**
   * Validate authentication status on a LinkedIn page
   *
   * Checks for indicators that authentication was successful:
   * - No login form present
   * - Feed container or navigation present
   * - No "session expired" messages
   *
   * @param page - Playwright page instance (should be on a LinkedIn page)
   * @param timeout - Maximum time to wait for validation (default: 10000ms)
   * @returns True if authenticated, false otherwise
   */
  async validateAuthentication(page: Page, timeout: number = 10000): Promise<boolean> {
    try {
      console.log('Validating LinkedIn authentication...');

      // Wait for page to be in a stable state
      await page.waitForLoadState('domcontentloaded', { timeout });

      // Check 1: Login form should NOT be present
      const loginForm = await page.$('form[data-id="sign-in-form"]');
      if (loginForm) {
        console.error('Authentication failed: Login form detected on page');
        this.isAuthenticated = false;
        throw new AuthenticationError(
          'LinkedIn cookies have expired or are invalid.\n' +
          'You are being shown the login page instead of the authenticated content.\n' +
          'Please extract fresh cookies from a logged-in LinkedIn session.',
          'AUTHENTICATION_EXPIRED'
        );
      }

      // Check 2: Alternative login indicators
      const signInText = await page.locator('text=/sign in/i').first().count();
      if (signInText > 0) {
        const pageTitle = await page.title();
        if (pageTitle.toLowerCase().includes('login') || pageTitle.toLowerCase().includes('sign in')) {
          console.error('Authentication failed: Sign-in page detected');
          this.isAuthenticated = false;
          throw new AuthenticationError(
            'Authentication required. The page is requesting sign-in.\n' +
            'Your LinkedIn session may have expired.',
            'AUTHENTICATION_REQUIRED'
          );
        }
      }

      // Check 3: Look for authenticated page indicators
      // LinkedIn's main navigation is only visible when authenticated
      const navBar = await page.$('nav[aria-label="Primary Navigation"]');
      const feedContainer = await page.$('div[class*="feed-container"]');
      const globalNav = await page.$('.global-nav');

      if (!navBar && !feedContainer && !globalNav) {
        console.warn('Warning: Could not find authenticated page indicators');
        console.warn('This may indicate the page structure has changed or authentication failed');
      }

      // Check 4: Look for session expired messages
      const sessionExpired = await page.locator('text=/session.*expired/i').first().count();
      if (sessionExpired > 0) {
        console.error('Authentication failed: Session expired message detected');
        this.isAuthenticated = false;
        throw new AuthenticationError(
          'Your LinkedIn session has expired.\n' +
          'Please log in to LinkedIn in your browser and extract fresh cookies.',
          'SESSION_EXPIRED'
        );
      }

      // Check 5: Look for account restriction messages
      const restricted = await page.locator('text=/account.*restricted/i').first().count();
      if (restricted > 0) {
        console.error('Authentication failed: Account restricted');
        this.isAuthenticated = false;
        throw new AuthenticationError(
          'Your LinkedIn account appears to be restricted.\n' +
          'This may be due to unusual activity. Please check your account status.',
          'ACCOUNT_RESTRICTED'
        );
      }

      console.log('Authentication validation successful');
      this.isAuthenticated = true;
      return true;

    } catch (error) {
      if (error instanceof AuthenticationError) {
        throw error;
      }

      console.error('Error during authentication validation:', error);
      this.isAuthenticated = false;
      throw new AuthenticationError(
        `Authentication validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'VALIDATION_ERROR'
      );
    }
  }

  /**
   * Check if currently authenticated
   *
   * @returns True if authentication has been validated, false otherwise
   */
  isAuthenticationValid(): boolean {
    return this.isAuthenticated;
  }

  /**
   * Perform complete authentication flow
   *
   * Convenience method that loads cookies, injects them into context,
   * navigates to a test page, and validates authentication.
   *
   * @param context - Playwright browser context
   * @param page - Playwright page instance
   * @param cookieString - Cookie string to use for authentication
   * @param testUrl - Optional URL to navigate to for validation (default: LinkedIn feed)
   * @returns True if authentication successful
   */
  async authenticate(
    context: BrowserContext,
    page: Page,
    cookieString: string,
    testUrl: string = 'https://www.linkedin.com/feed/'
  ): Promise<boolean> {
    try {
      // Step 1: Load and parse cookies
      console.log('Step 1: Loading cookies...');
      this.loadCookies(cookieString);

      // Step 2: Inject cookies into browser context
      console.log('Step 2: Injecting cookies into browser...');
      await this.injectCookies(context);

      // Step 3: Navigate to test page
      console.log(`Step 3: Navigating to ${testUrl}...`);
      await page.goto(testUrl, {
        waitUntil: 'domcontentloaded',
        timeout: 30000,
      });

      // Step 4: Validate authentication
      console.log('Step 4: Validating authentication...');
      await this.validateAuthentication(page);

      console.log('Authentication flow completed successfully');
      return true;

    } catch (error) {
      if (error instanceof AuthenticationError) {
        console.error(`Authentication failed: ${error.message}`);
        throw error;
      }

      throw new AuthenticationError(
        `Authentication flow failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'AUTHENTICATION_FLOW_FAILED'
      );
    }
  }

  /**
   * Clear loaded cookies and reset authentication state
   */
  reset(): void {
    this.cookies = [];
    this.isAuthenticated = false;
    console.log('Authentication handler reset');
  }
}

/**
 * Create and configure a new AuthHandler instance
 *
 * @param cookieString - Optional cookie string to load immediately
 * @returns Configured AuthHandler instance
 */
export function createAuthHandler(cookieString?: string): AuthHandler {
  const handler = new AuthHandler();

  if (cookieString) {
    handler.loadCookies(cookieString);
  }

  return handler;
}
