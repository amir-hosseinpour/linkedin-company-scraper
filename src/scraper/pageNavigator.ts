// Navigate to LinkedIn company posts page and validate load

import { Page } from 'playwright';
import { SELECTORS } from '../utils/selectors.js';

/**
 * Construct LinkedIn company posts URL from company slug
 */
export function constructCompanyPostsUrl(companySlug: string): string {
  return `https://www.linkedin.com/company/${companySlug}/posts/?feedView=all`;
}

/**
 * Check if user is authenticated
 * Returns true if logged in, false otherwise
 */
async function checkAuthentication(page: Page): Promise<boolean> {
  try {
    // Check for common authentication indicators
    const currentUrl = page.url();

    // If redirected to login page, not authenticated
    if (currentUrl.includes('/login') || currentUrl.includes('/uas/login')) {
      console.error('Not authenticated - redirected to login page');
      return false;
    }

    // Check for feed container (indicates successful page load)
    const feedContainer = await page.locator(SELECTORS.FEED_CONTAINER).first();
    const hasFeed = await feedContainer.isVisible({ timeout: 5000 }).catch(() => false);

    if (!hasFeed) {
      console.error('Feed container not found - authentication might have failed');
      return false;
    }

    return true;
  } catch (error) {
    console.error('Error checking authentication:', error);
    return false;
  }
}

/**
 * Wait for the feed to load completely
 */
async function waitForFeedLoad(page: Page, timeout: number): Promise<boolean> {
  try {
    console.log('Waiting for feed to load...');

    // Wait for feed container
    await page.waitForSelector(SELECTORS.FEED_CONTAINER, {
      state: 'visible',
      timeout: timeout,
    });

    // Wait for at least one post to appear
    await page.waitForSelector(SELECTORS.POST_CONTAINER, {
      state: 'visible',
      timeout: timeout,
    });

    // Wait for any loading spinners to disappear
    await page.waitForSelector(SELECTORS.LOADING.SPINNER, {
      state: 'hidden',
      timeout: 5000,
    }).catch(() => {
      // Spinner might not exist, which is fine
    });

    console.log('Feed loaded successfully');
    return true;
  } catch (error) {
    console.error('Error waiting for feed to load:', error);
    return false;
  }
}

/**
 * Check if the page loaded correctly and has posts
 */
async function validatePageLoad(page: Page): Promise<boolean> {
  try {
    // Check if feed container exists
    const feedContainer = await page.locator(SELECTORS.FEED_CONTAINER).first();
    const hasFeed = await feedContainer.isVisible().catch(() => false);

    if (!hasFeed) {
      console.error('Feed container not visible');
      return false;
    }

    // Check if at least one post exists
    const posts = await page.locator(SELECTORS.POST_CONTAINER).all();
    const postCount = posts.length;

    if (postCount === 0) {
      console.error('No posts found on page');
      return false;
    }

    console.log(`Page validation successful - found ${postCount} initial posts`);
    return true;
  } catch (error) {
    console.error('Error validating page load:', error);
    return false;
  }
}

/**
 * Take a screenshot for debugging purposes
 */
async function takeDebugScreenshot(page: Page, reason: string): Promise<void> {
  try {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `error-${reason}-${timestamp}.png`;
    const path = `./output/${filename}`;

    await page.screenshot({ path, fullPage: true });
    console.log(`Debug screenshot saved: ${path}`);
  } catch (error) {
    console.error('Failed to take debug screenshot:', error);
  }
}

/**
 * Navigate to LinkedIn company posts page
 * Returns true if navigation successful, false otherwise
 */
export async function navigateToCompanyPosts(
  page: Page,
  companySlug: string,
  timeout: number = 30000
): Promise<boolean> {
  try {
    console.log(`Navigating to company: ${companySlug}`);

    const url = constructCompanyPostsUrl(companySlug);
    console.log(`Target URL: ${url}`);

    // Log all cookies before navigation
    const context = page.context();
    const cookies = await context.cookies();
    console.log(`📊 Cookies available before navigation: ${cookies.length}`);
    console.log('Cookie details:', cookies.map(c => ({
      name: c.name,
      domain: c.domain,
      secure: c.secure,
      sameSite: c.sameSite,
    })));

    // Navigate to the company posts page
    console.log('🚀 Starting navigation...');
    const response = await page.goto(url, {
      waitUntil: 'domcontentloaded',
      timeout: timeout,
    });

    // Check final URL after any redirects
    const finalUrl = page.url();
    console.log(`Final URL after navigation: ${finalUrl}`);

    // Detect redirect loops
    if (finalUrl !== url) {
      console.warn(`⚠️  URL changed during navigation!`);
      console.warn(`   Expected: ${url}`);
      console.warn(`   Got:      ${finalUrl}`);

      // Check if redirected to login
      if (finalUrl.includes('/login') || finalUrl.includes('/uas/login')) {
        console.error('❌ Redirected to login page - cookies not working!');
        await takeDebugScreenshot(page, 'redirected-to-login');
        return false;
      }
    }

    // Check response status
    if (!response) {
      console.error('Navigation failed - no response received');
      await takeDebugScreenshot(page, 'no-response');
      return false;
    }

    const status = response.status();
    console.log(`Response status: ${status}`);

    if (status >= 400) {
      console.error(`Navigation failed with status ${status}`);
      await takeDebugScreenshot(page, `status-${status}`);
      return false;
    }

    // Check authentication
    const isAuthenticated = await checkAuthentication(page);
    if (!isAuthenticated) {
      console.error('Authentication check failed');
      await takeDebugScreenshot(page, 'auth-failed');
      return false;
    }

    console.log('Authentication verified');

    // Wait for feed to load
    const feedLoaded = await waitForFeedLoad(page, timeout);
    if (!feedLoaded) {
      console.error('Feed failed to load');
      await takeDebugScreenshot(page, 'feed-not-loaded');
      return false;
    }

    // Validate page load
    const isValid = await validatePageLoad(page);
    if (!isValid) {
      console.error('Page validation failed');
      await takeDebugScreenshot(page, 'validation-failed');
      return false;
    }

    console.log('Navigation successful');
    return true;
  } catch (error: any) {
    if (error?.message?.includes('ERR_TOO_MANY_REDIRECTS')) {
      console.error('\n❌ ERR_TOO_MANY_REDIRECTS - LinkedIn cookies are expired or invalid!');
      console.error('Run: bun run extract-cookies.ts  to get fresh cookies\n');
    }
    console.error('Error navigating to company posts:', error);
    await takeDebugScreenshot(page, 'exception');
    return false;
  }
}

/**
 * Check if a company page exists
 * Returns true if company exists, false if 404
 */
export async function checkCompanyExists(
  page: Page,
  companySlug: string,
  timeout: number = 10000
): Promise<boolean> {
  try {
    const url = constructCompanyPostsUrl(companySlug);
    const response = await page.goto(url, {
      waitUntil: 'domcontentloaded',
      timeout: timeout,
    });

    if (!response) {
      return false;
    }

    const status = response.status();
    return status < 400;
  } catch (error) {
    console.error('Error checking company existence:', error);
    return false;
  }
}

/**
 * Get the current page URL
 */
export function getCurrentUrl(page: Page): string {
  return page.url();
}

/**
 * Refresh the page
 */
export async function refreshPage(page: Page): Promise<void> {
  await page.reload({ waitUntil: 'domcontentloaded' });
}
