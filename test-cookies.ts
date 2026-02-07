/**
 * Cookie Testing and Validation Script
 *
 * This script helps diagnose LinkedIn cookie issues by:
 * 1. Testing if cookies are valid
 * 2. Showing what cookies LinkedIn sets during a normal session
 * 3. Helping extract the correct cookie format
 */

import { chromium } from 'playwright';

async function testCookies() {
  console.log('🔍 LinkedIn Cookie Diagnostics\n');

  const browser = await chromium.launch({
    headless: false, // Keep visible to see what happens
  });

  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
  });

  const page = await context.newPage();

  try {
    // Test 1: Load LinkedIn without cookies
    console.log('Test 1: Loading LinkedIn without cookies...');
    await page.goto('https://www.linkedin.com/', {
      waitUntil: 'networkidle',
      timeout: 30000,
    });

    console.log(`  Final URL: ${page.url()}`);

    // Get all cookies that LinkedIn set
    const allCookies = await context.cookies();
    console.log(`  Cookies set by LinkedIn: ${allCookies.length}\n`);

    console.log('📋 Cookies LinkedIn set automatically:');
    for (const cookie of allCookies) {
      console.log(`  - ${cookie.name}`);
      console.log(`    Domain: ${cookie.domain}`);
      console.log(`    HttpOnly: ${cookie.httpOnly}`);
      console.log(`    Secure: ${cookie.secure}`);
      console.log(`    SameSite: ${cookie.sameSite}`);
      console.log();
    }

    console.log('\n⚠️  IMPORTANT: You need to log in manually now!');
    console.log('Please log in to LinkedIn in the browser window that opened.');
    console.log('After logging in, navigate to a company page.');
    console.log('Press Enter here when you\'re done...');

    // Wait for user to press Enter
    await new Promise<void>((resolve) => {
      process.stdin.once('data', () => resolve());
    });

    // Get cookies after login
    const loggedInCookies = await context.cookies();
    console.log('\n✅ Cookies after login:');
    console.log(`Total cookies: ${loggedInCookies.length}\n`);

    // Filter for important LinkedIn cookies
    const importantCookies = loggedInCookies.filter(c =>
      c.name.startsWith('li_') ||
      c.name === 'JSESSIONID' ||
      c.name === 'bcookie' ||
      c.name === 'bscookie' ||
      c.name === 'lidc' ||
      c.name === 'lang'
    );

    console.log('🔑 Important LinkedIn cookies:');
    for (const cookie of importantCookies) {
      const valuePreview = cookie.value.length > 20
        ? cookie.value.substring(0, 8) + '...' + cookie.value.substring(cookie.value.length - 8)
        : cookie.value;

      console.log(`  ${cookie.name}=${valuePreview}`);
      console.log(`    Domain: ${cookie.domain}, HttpOnly: ${cookie.httpOnly}, Secure: ${cookie.secure}, SameSite: ${cookie.sameSite}`);
    }

    // Generate cookie string for .env
    console.log('\n📝 Cookie string for .env file:');
    const cookieString = importantCookies
      .map(c => `${c.name}=${c.value}`)
      .join('; ');
    console.log(`LINKEDIN_COOKIES="${cookieString}"`);

    console.log('\n✅ Cookie diagnostic complete!');

  } catch (error) {
    console.error('❌ Error during cookie test:', error);
  } finally {
    console.log('\nPress Enter to close the browser...');
    await new Promise<void>((resolve) => {
      process.stdin.once('data', () => resolve());
    });
    await browser.close();
  }
}

testCookies();
