/**
 * Progress Display Module
 *
 * Displays real-time scraping progress in the terminal:
 * - Progress bar for scrolling/scraping
 * - Post count updates
 * - Status messages
 * - Time elapsed
 * - ETA calculation
 */

export interface ProgressStats {
  /**
   * Current number of posts scraped
   */
  postsScraped: number;

  /**
   * Total posts target (0 if unknown)
   */
  totalPosts?: number;

  /**
   * Current scroll position
   */
  scrollPosition?: number;

  /**
   * Total scroll height
   */
  scrollHeight?: number;

  /**
   * Current action being performed
   */
  currentAction: string;

  /**
   * Time elapsed in milliseconds
   */
  elapsedMs: number;

  /**
   * Error count
   */
  errors: number;

  /**
   * Warning count
   */
  warnings: number;
}

export class ProgressDisplay {
  private startTime: Date;
  private lastUpdateTime: number;
  private isInteractive: boolean;
  private verbose: boolean;

  constructor(verbose: boolean = false) {
    this.startTime = new Date();
    this.lastUpdateTime = Date.now();
    this.isInteractive = process.stdout.isTTY ?? false;
    this.verbose = verbose;
  }

  /**
   * Initialize progress display
   */
  start(companyName: string): void {
    console.log('');
    console.log('═══════════════════════════════════════════════════════');
    console.log('  LinkedIn Company Posts Scraper');
    console.log('═══════════════════════════════════════════════════════');
    console.log('');
    console.log(`📦 Company: ${companyName}`);
    console.log(`⏰ Started: ${this.startTime.toLocaleString()}`);
    console.log('');
  }

  /**
   * Update progress display
   */
  update(stats: ProgressStats): void {
    const now = Date.now();

    // Throttle updates to max once per 500ms for performance
    if (!this.verbose && now - this.lastUpdateTime < 500) {
      return;
    }

    this.lastUpdateTime = now;

    if (this.isInteractive) {
      this.updateInteractive(stats);
    } else {
      this.updateNonInteractive(stats);
    }
  }

  /**
   * Update progress (interactive mode with cursor control)
   */
  private updateInteractive(stats: ProgressStats): void {
    // Clear previous line and move cursor up
    process.stdout.write('\r\x1b[K');

    const progressBar = this.createProgressBar(stats);
    const timeElapsed = this.formatDuration(stats.elapsedMs);
    const eta = this.calculateETA(stats);

    let line = `📊 ${stats.postsScraped} posts`;

    if (stats.totalPosts && stats.totalPosts > 0) {
      line += ` / ${stats.totalPosts}`;
    }

    line += ` │ ${progressBar} │ ${timeElapsed}`;

    if (eta) {
      line += ` │ ETA: ${eta}`;
    }

    if (stats.errors > 0) {
      line += ` │ ⚠️ ${stats.errors} errors`;
    }

    line += ` │ ${stats.currentAction}`;

    process.stdout.write(line);
  }

  /**
   * Update progress (non-interactive mode, new line each time)
   */
  private updateNonInteractive(stats: ProgressStats): void {
    const timeElapsed = this.formatDuration(stats.elapsedMs);

    console.log(
      `[${timeElapsed}] ${stats.postsScraped} posts scraped - ${stats.currentAction}`
    );

    if (this.verbose && stats.scrollPosition && stats.scrollHeight) {
      const scrollPercent = Math.round((stats.scrollPosition / stats.scrollHeight) * 100);
      console.log(`  Scroll: ${scrollPercent}% (${stats.scrollPosition} / ${stats.scrollHeight})`);
    }
  }

  /**
   * Log a status message
   */
  status(message: string, level: 'info' | 'success' | 'warning' | 'error' = 'info'): void {
    const icon = this.getIcon(level);
    const timestamp = this.formatDuration(Date.now() - this.startTime.getTime());

    if (this.isInteractive) {
      // Clear current line
      process.stdout.write('\r\x1b[K');
    }

    console.log(`${icon} [${timestamp}] ${message}`);
  }

  /**
   * Log verbose message (only if verbose mode enabled)
   */
  logVerbose(message: string): void {
    if (this.verbose) {
      const timestamp = this.formatDuration(Date.now() - this.startTime.getTime());
      console.log(`   [${timestamp}] ${message}`);
    }
  }

  /**
   * Display completion summary
   */
  complete(stats: ProgressStats): void {
    if (this.isInteractive) {
      // Clear progress line
      process.stdout.write('\r\x1b[K');
    }

    console.log('');
    console.log('─────────────────────────────────────────────────────');
    console.log('  Scraping Complete');
    console.log('─────────────────────────────────────────────────────');
    console.log('');
    console.log(`✅ Posts scraped: ${stats.postsScraped}`);

    if (stats.errors > 0) {
      console.log(`⚠️  Errors: ${stats.errors}`);
    }

    if (stats.warnings > 0) {
      console.log(`⚡ Warnings: ${stats.warnings}`);
    }

    console.log(`⏱️  Time elapsed: ${this.formatDuration(stats.elapsedMs)}`);
    console.log('');
  }

  /**
   * Display error
   */
  error(message: string, error?: Error): void {
    console.error('');
    console.error('❌ ERROR:', message);

    if (error && this.verbose) {
      console.error('');
      console.error('Details:', error.message);
      if (error.stack) {
        console.error('');
        console.error('Stack trace:');
        console.error(error.stack);
      }
    }

    console.error('');
  }

  /**
   * Create progress bar string
   */
  private createProgressBar(stats: ProgressStats): string {
    const barLength = 20;

    if (!stats.totalPosts || stats.totalPosts === 0) {
      // Indeterminate progress - show spinner
      const spinnerFrames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
      const frame = spinnerFrames[Math.floor(Date.now() / 100) % spinnerFrames.length];
      return `${frame} Processing`;
    }

    const progress = Math.min(stats.postsScraped / stats.totalPosts, 1);
    const filledLength = Math.round(barLength * progress);
    const emptyLength = barLength - filledLength;

    const filled = '█'.repeat(filledLength);
    const empty = '░'.repeat(emptyLength);
    const percentage = Math.round(progress * 100);

    return `${filled}${empty} ${percentage}%`;
  }

  /**
   * Calculate ETA (estimated time of arrival)
   */
  private calculateETA(stats: ProgressStats): string | null {
    if (!stats.totalPosts || stats.totalPosts === 0 || stats.postsScraped === 0) {
      return null;
    }

    const progress = stats.postsScraped / stats.totalPosts;
    if (progress === 0) {
      return null;
    }

    const estimatedTotalMs = stats.elapsedMs / progress;
    const remainingMs = estimatedTotalMs - stats.elapsedMs;

    return this.formatDuration(remainingMs);
  }

  /**
   * Format duration in human-readable format
   */
  private formatDuration(ms: number): string {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);

    if (hours > 0) {
      return `${hours}h ${minutes % 60}m ${seconds % 60}s`;
    } else if (minutes > 0) {
      return `${minutes}m ${seconds % 60}s`;
    } else {
      return `${seconds}s`;
    }
  }

  /**
   * Get icon for status level
   */
  private getIcon(level: 'info' | 'success' | 'warning' | 'error'): string {
    switch (level) {
      case 'success':
        return '✅';
      case 'warning':
        return '⚠️';
      case 'error':
        return '❌';
      case 'info':
      default:
        return 'ℹ️';
    }
  }

  /**
   * Get elapsed time since start
   */
  getElapsedMs(): number {
    return Date.now() - this.startTime.getTime();
  }

  /**
   * Reset start time
   */
  reset(): void {
    this.startTime = new Date();
    this.lastUpdateTime = Date.now();
  }
}

/**
 * Create a progress display instance
 */
export function createProgressDisplay(verbose: boolean = false): ProgressDisplay {
  return new ProgressDisplay(verbose);
}
