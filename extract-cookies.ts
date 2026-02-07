#!/usr/bin/env bun
/**
 * LinkedIn Cookie Extractor
 *
 * Opens a browser window, auto-detects when you log in to LinkedIn,
 * extracts ALL cookies as JSON (preserving httpOnly/secure/sameSite),
 * and updates your .env file.
 */

import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

const GREEN = '\x1b[32m';
const BLUE = '\x1b[34m';
const YELLOW = '\x1b[33m';
const RED = '\x1b[31m';
const RESET = '\x1b[0m';

async function main() {
  console.log(`
${BLUE}═══════════════════════════════════════════════════════
  LinkedIn Cookie Extractor
═══════════════════════════════════════════════════════${RESET}

This tool will:
1. Open a browser window
2. Auto-detect when you log in to LinkedIn
3. Extract all cookies (preserving full attributes)
4. Update your .env file automatically

${YELLOW}A browser window will open - log in to LinkedIn there.${RESET}
`);

  await new Promise(resolve => setTimeout(resolve, 1000));

  console.log(`${BLUE}Launching browser...${RESET}\n`);

  const browser = await chromium.launch({
    headless: false,
    args: [
      '--no-sandbox',
      '--disable-blink-features=AutomationControlled',
    ],
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  });

  const page = await context.newPage();

  console.log(`${BLUE}Navigating to LinkedIn login...${RESET}\n`);
  await page.goto('https://www.linkedin.com/login');

  console.log(`
${GREEN}═══════════════════════════════════════════════════════${RESET}
${GREEN}ACTION REQUIRED:${RESET}

  ${YELLOW}Log in to LinkedIn${RESET} in the browser window.

  I'll auto-detect when you're logged in.
  (Polling every 3 seconds for li_at cookie...)

${GREEN}═══════════════════════════════════════════════════════${RESET}
`);

  // Auto-detect login by polling for the li_at cookie
  const MAX_WAIT_MS = 180_000; // 3 minutes max
  const POLL_INTERVAL = 3_000;
  const startTime = Date.now();
  let loggedIn = false;

  while (Date.now() - startTime < MAX_WAIT_MS) {
    const cookies = await context.cookies();
    const hasLiAt = cookies.some(c => c.name === 'li_at' && c.value.length > 10);

    if (hasLiAt) {
      // Double-check we're on a logged-in page
      const url = page.url();
      if (!url.includes('/login') && !url.includes('/uas/login')) {
        loggedIn = true;
        break;
      }
    }

    const elapsed = Math.round((Date.now() - startTime) / 1000);
    process.stdout.write(`\r  Waiting for login... (${elapsed}s)`);
    await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL));
  }

  if (!loggedIn) {
    console.log(`\n\n${RED}Timed out waiting for login after 3 minutes.${RESET}`);
    await browser.close();
    process.exit(1);
  }

  // Small extra wait for all cookies to settle
  console.log(`\n\n${GREEN}Login detected!${RESET} Waiting for cookies to settle...`);
  await new Promise(resolve => setTimeout(resolve, 3000));

  console.log(`${BLUE}Extracting cookies...${RESET}\n`);

  // Get all cookies
  const allCookies = await context.cookies();

  // Filter for LinkedIn cookies
  const linkedinCookies = allCookies.filter(cookie =>
    cookie.domain.includes('linkedin.com')
  );

  if (linkedinCookies.length === 0) {
    console.log(`${RED}No LinkedIn cookies found!${RESET}`);
    await browser.close();
    process.exit(1);
  }

  console.log(`${GREEN}Found ${linkedinCookies.length} LinkedIn cookies${RESET}\n`);

  // Check for required cookies
  const requiredCookies = ['li_at', 'JSESSIONID'];
  console.log(`${BLUE}Required cookies:${RESET}`);
  requiredCookies.forEach(name => {
    const found = linkedinCookies.some(c => c.name === name);
    const icon = found ? 'OK' : 'MISSING';
    const color = found ? GREEN : RED;
    console.log(`  ${color}[${icon}] ${name}${RESET}`);
  });

  const importantCookies = ['lidc', 'bcookie', 'bscookie', 'lang'];
  console.log(`\n${BLUE}Important cookies:${RESET}`);
  importantCookies.forEach(name => {
    const found = linkedinCookies.some(c => c.name === name);
    const icon = found ? 'OK' : 'WARN';
    const color = found ? GREEN : YELLOW;
    console.log(`  ${color}[${icon}] ${name}${RESET}`);
  });

  const missingRequired = requiredCookies.filter(name =>
    !linkedinCookies.some(c => c.name === name)
  );

  if (missingRequired.length > 0) {
    console.log(`\n${RED}Missing required cookies: ${missingRequired.join(', ')}${RESET}`);
    console.log(`${YELLOW}Make sure you're fully logged in to LinkedIn.${RESET}\n`);
    await browser.close();
    process.exit(1);
  }

  // Save as JSON array preserving all original cookie attributes
  const cookieJson = linkedinCookies.map(cookie => ({
    name: cookie.name,
    value: cookie.value,
    domain: cookie.domain,
    path: cookie.path,
    expires: cookie.expires,
    httpOnly: cookie.httpOnly,
    secure: cookie.secure,
    sameSite: cookie.sameSite,
  }));

  const cookieJsonString = JSON.stringify(cookieJson);

  // Read current .env file
  const envPath = join(process.cwd(), '.env');
  let envContent = '';
  try {
    envContent = readFileSync(envPath, 'utf-8');
  } catch (error) {
    console.log(`\n${YELLOW}No .env file found, creating new one...${RESET}`);
  }

  // Update LINKEDIN_COOKIES in .env - use single quotes inside to avoid JSON quote conflicts
  const cookieLine = `LINKEDIN_COOKIES='${cookieJsonString}'`;

  if (envContent.includes('LINKEDIN_COOKIES=')) {
    // Replace existing line (handle both single and double quoted values, and multi-char values)
    envContent = envContent.replace(
      /LINKEDIN_COOKIES=.*/,
      cookieLine
    );
  } else {
    envContent = cookieLine + '\n' + envContent;
  }

  // Write updated .env file
  writeFileSync(envPath, envContent, 'utf-8');

  console.log(`\n${GREEN}Updated .env file with ${linkedinCookies.length} cookies (JSON format)${RESET}`);

  // Display summary
  console.log(`
${GREEN}═══════════════════════════════════════════════════════
  SUCCESS
═══════════════════════════════════════════════════════${RESET}

${GREEN}Extracted ${linkedinCookies.length} cookies (JSON format - preserves httpOnly/secure/sameSite)${RESET}
${GREEN}Updated .env file${RESET}

${BLUE}Cookies:${RESET}
${linkedinCookies.slice(0, 10).map(c => `  ${c.name} (httpOnly:${c.httpOnly}, secure:${c.secure}, sameSite:${c.sameSite})`).join('\n')}
${linkedinCookies.length > 10 ? `  ... and ${linkedinCookies.length - 10} more` : ''}

${BLUE}Location:${RESET} ${envPath}

${GREEN}═══════════════════════════════════════════════════════${RESET}

${BLUE}Ready to scrape! Run:${RESET}
  ${GREEN}bun run src/index.ts acme-corp --max-posts 30${RESET}

${GREEN}═══════════════════════════════════════════════════════${RESET}
`);

  await browser.close();
  process.exit(0);
}

main().catch(error => {
  console.error(`${RED}Error:${RESET}`, error.message);
  process.exit(1);
});
