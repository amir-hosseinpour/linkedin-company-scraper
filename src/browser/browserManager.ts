/**
 * Browser Manager Module
 *
 * Manages Playwright browser lifecycle with anti-detection measures.
 * Configures browser with stealth settings, realistic user agents,
 * and viewport randomization to avoid bot detection.
 */

import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { getRandomUserAgent, getRandomViewport, getStealthConfig } from '../utils/antiDetection';

export interface BrowserConfig {
  headless?: boolean;
  userAgent?: string;
  viewport?: { width: number; height: number };
  locale?: string;
  timezone?: string;
  slowMo?: number;
  devtools?: boolean;
}

export interface BrowserManagerOptions {
  config?: BrowserConfig;
  enableStealth?: boolean;
  blockImages?: boolean;
  blockMedia?: boolean;
}

/**
 * Browser Manager
 *
 * Manages Playwright browser instance with anti-detection configurations.
 * Handles browser launch, context creation, and cleanup operations.
 */
export class BrowserManager {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  private config: BrowserConfig;
  private enableStealth: boolean;
  private blockImages: boolean;
  private blockMedia: boolean;

  constructor(options: BrowserManagerOptions = {}) {
    // Apply stealth config if enabled
    const stealthConfig = options.enableStealth !== false ? getStealthConfig() : {};

    this.config = {
      headless: true,
      slowMo: 0,
      devtools: false,
      ...stealthConfig,
      ...options.config,
    };

    this.enableStealth = options.enableStealth !== false;
    this.blockImages = options.blockImages ?? false;
    this.blockMedia = options.blockMedia ?? false;
  }

  /**
   * Launch Chromium browser with anti-detection settings
   *
   * @returns Browser instance
   */
  async launch(): Promise<Browser> {
    console.log('Launching Chromium browser with anti-detection settings...');

    const launchOptions = {
      headless: this.config.headless,
      slowMo: this.config.slowMo,
      devtools: this.config.devtools,

      // Anti-detection: Remove automation indicators
      args: [
        '--disable-blink-features=AutomationControlled',
        '--disable-features=IsolateOrigins,site-per-process',
        '--disable-site-isolation-trials',
        '--disable-web-security',
        '--disable-features=VizDisplayCompositor',
        '--disable-ipc-flooding-protection',
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--disable-gpu',
        '--window-size=' + (this.config.viewport?.width || 1920) + ',' + (this.config.viewport?.height || 1080),
      ],
    };

    this.browser = await chromium.launch(launchOptions);
    console.log('Browser launched successfully');

    return this.browser;
  }

  /**
   * Create browser context with stealth configurations
   *
   * @returns Browser context
   */
  async createContext(): Promise<BrowserContext> {
    if (!this.browser) {
      throw new Error('Browser not launched. Call launch() first.');
    }

    console.log('Creating browser context with stealth settings...');

    const contextOptions = {
      userAgent: this.config.userAgent || getRandomUserAgent(),
      viewport: this.config.viewport || getRandomViewport(),
      locale: this.config.locale || 'en-US',
      timezoneId: this.config.timezone || 'America/New_York',

      // Permissions
      permissions: [],

      // Geo location (optional, can be randomized)
      geolocation: undefined,

      // Color scheme
      colorScheme: 'light' as const,

      // Accept downloads
      acceptDownloads: false,

      // Device scale factor for high DPI displays
      deviceScaleFactor: 1,

      // Java enabled
      javaScriptEnabled: true,

      // Bypass CSP
      bypassCSP: true,
    };

    this.context = await this.browser.newContext(contextOptions);

    // Apply additional stealth measures
    if (this.enableStealth) {
      await this.applyStealthMeasures(this.context);
    }

    // Set up resource blocking if enabled
    if (this.blockImages || this.blockMedia) {
      await this.setupResourceBlocking(this.context);
    }

    console.log('Browser context created with configuration:', {
      userAgent: contextOptions.userAgent,
      viewport: contextOptions.viewport,
      locale: contextOptions.locale,
      timezone: contextOptions.timezoneId,
    });

    return this.context;
  }

  /**
   * Apply stealth measures to browser context
   * Overrides navigator properties to hide automation indicators
   *
   * @param context - Browser context
   */
  private async applyStealthMeasures(context: BrowserContext): Promise<void> {
    console.log('Applying stealth measures...');

    // Add init script to run on every page before any other scripts
    await context.addInitScript(() => {
      // Override navigator.webdriver
      Object.defineProperty(navigator, 'webdriver', {
        get: () => false,
      });

      // Override navigator.plugins
      Object.defineProperty(navigator, 'plugins', {
        get: () => [
          {
            0: {
              type: 'application/x-google-chrome-pdf',
              suffixes: 'pdf',
              description: 'Portable Document Format',
              enabledPlugin: Plugin,
            },
            description: 'Portable Document Format',
            filename: 'internal-pdf-viewer',
            length: 1,
            name: 'Chrome PDF Plugin',
          },
          {
            0: {
              type: 'application/pdf',
              suffixes: 'pdf',
              description: '',
              enabledPlugin: Plugin,
            },
            description: '',
            filename: 'mhjfbmdgcfjbbpaeojofohoefgiehjai',
            length: 1,
            name: 'Chrome PDF Viewer',
          },
        ],
      });

      // Override navigator.languages
      Object.defineProperty(navigator, 'languages', {
        get: () => ['en-US', 'en'],
      });

      // Override permissions
      const originalQuery = window.navigator.permissions.query;
      window.navigator.permissions.query = (parameters: any) => {
        return parameters.name === 'notifications'
          ? Promise.resolve({ state: Notification.permission } as PermissionStatus)
          : originalQuery(parameters);
      };

      // Add chrome runtime object (fake)
      (window as any).chrome = {
        runtime: {},
      };

      // Mock battery API to avoid detection
      if (!(navigator as any).getBattery) {
        (navigator as any).getBattery = () => {
          return Promise.resolve({
            charging: true,
            chargingTime: 0,
            dischargingTime: Infinity,
            level: 1,
            addEventListener: () => {},
            removeEventListener: () => {},
            dispatchEvent: () => true,
          });
        };
      }
    });

    console.log('Stealth measures applied successfully');
  }

  /**
   * Set up resource blocking to improve performance
   * Blocks images and media files if configured
   *
   * @param context - Browser context
   */
  private async setupResourceBlocking(context: BrowserContext): Promise<void> {
    console.log('Setting up resource blocking...');

    await context.route('**/*', (route) => {
      const request = route.request();
      const resourceType = request.resourceType();

      // Block images if configured
      if (this.blockImages && resourceType === 'image') {
        route.abort();
        return;
      }

      // Block media (video/audio) if configured
      if (this.blockMedia && (resourceType === 'media' || resourceType === 'font')) {
        route.abort();
        return;
      }

      // Allow all other requests
      route.continue();
    });

    console.log('Resource blocking configured:', {
      blockImages: this.blockImages,
      blockMedia: this.blockMedia,
    });
  }

  /**
   * Create a new page in the current context
   *
   * @returns Page instance
   */
  async newPage(): Promise<Page> {
    if (!this.context) {
      throw new Error('Browser context not created. Call createContext() first.');
    }

    this.page = await this.context.newPage();
    console.log('New page created');

    return this.page;
  }

  /**
   * Get the current browser instance
   *
   * @returns Browser instance or null if not launched
   */
  getBrowser(): Browser | null {
    return this.browser;
  }

  /**
   * Get the current browser context
   *
   * @returns Browser context or null if not created
   */
  getContext(): BrowserContext | null {
    return this.context;
  }

  /**
   * Get the current page
   *
   * @returns Page instance or null if not created
   */
  getPage(): Page | null {
    return this.page;
  }

  /**
   * Initialize browser with all components
   * Convenience method that launches browser, creates context, and creates page
   *
   * @returns Object containing browser, context, and page instances
   */
  async initialize(): Promise<{
    browser: Browser;
    context: BrowserContext;
    page: Page;
  }> {
    console.log('Initializing browser manager...');

    const browser = await this.launch();
    const context = await this.createContext();
    const page = await this.newPage();

    console.log('Browser manager initialized successfully');

    return { browser, context, page };
  }

  /**
   * Close the current page
   */
  async closePage(): Promise<void> {
    if (this.page) {
      await this.page.close();
      this.page = null;
      console.log('Page closed');
    }
  }

  /**
   * Close the browser context
   */
  async closeContext(): Promise<void> {
    if (this.context) {
      await this.context.close();
      this.context = null;
      console.log('Browser context closed');
    }
  }

  /**
   * Close the browser
   */
  async closeBrowser(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
      console.log('Browser closed');
    }
  }

  /**
   * Clean up all resources
   * Closes page, context, and browser in correct order
   */
  async cleanup(): Promise<void> {
    console.log('Cleaning up browser resources...');

    await this.closePage();
    await this.closeContext();
    await this.closeBrowser();

    console.log('Browser cleanup completed');
  }

  /**
   * Check if browser is currently running
   *
   * @returns True if browser is active
   */
  isActive(): boolean {
    return this.browser !== null && this.browser.isConnected();
  }

  /**
   * Update browser configuration
   * Note: Only affects future browser launches
   *
   * @param config - New configuration to merge with existing
   */
  updateConfig(config: Partial<BrowserConfig>): void {
    this.config = {
      ...this.config,
      ...config,
    };
    console.log('Browser configuration updated');
  }

  /**
   * Get current browser configuration
   *
   * @returns Current browser configuration
   */
  getConfig(): BrowserConfig {
    return { ...this.config };
  }
}

/**
 * Create and initialize a browser manager
 *
 * @param options - Browser manager options
 * @returns Configured BrowserManager instance
 */
export async function createBrowserManager(
  options?: BrowserManagerOptions
): Promise<BrowserManager> {
  const manager = new BrowserManager(options);
  await manager.initialize();
  return manager;
}

/**
 * Quick setup for testing purposes
 * Creates browser with visible window and slow motion
 *
 * @returns BrowserManager configured for testing
 */
export async function createTestBrowser(): Promise<BrowserManager> {
  const manager = new BrowserManager({
    config: {
      headless: false,
      slowMo: 100,
      devtools: true,
    },
    enableStealth: true,
    blockImages: false,
    blockMedia: false,
  });

  await manager.initialize();
  return manager;
}
