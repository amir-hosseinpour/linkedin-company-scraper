/**
 * Storage Manager - Handles saving scraped data to JSON files
 *
 * Features:
 * - Atomic write operations (write to temp file, then rename)
 * - Timestamped output filenames
 * - Pretty-printed JSON for human readability
 * - Automatic directory creation
 * - Backup of existing files
 */

import * as fs from 'fs';
import * as path from 'path';
import type { LinkedInPost } from '../types/index';

/**
 * Storage output format for JSON files
 * This is different from the scraper's internal ScraperOutput format
 */
interface StorageOutput {
  company: {
    name: string;
    slug: string;
    url: string;
  };
  metadata: {
    scrapedAt: string;
    totalPosts: number;
    version: string;
    executionTimeMs: number;
  };
  posts: LinkedInPost[];
}

export interface StorageConfig {
  /**
   * Output directory path
   * @default './output'
   */
  outputDir?: string;

  /**
   * Custom filename (without extension)
   * If not provided, auto-generates based on company and timestamp
   */
  filename?: string;

  /**
   * Pretty-print JSON output
   * @default true
   */
  prettyPrint?: boolean;

  /**
   * Create backup of existing file before overwriting
   * @default true
   */
  createBackup?: boolean;

  /**
   * Include raw HTML in output (for debugging)
   * @default false
   */
  includeRawHtml?: boolean;
}

export class StorageManager {
  private config: Required<Omit<StorageConfig, 'filename'>> & { filename?: string };

  constructor(config: StorageConfig = {}) {
    this.config = {
      outputDir: config.outputDir ?? './output',
      filename: config.filename,
      prettyPrint: config.prettyPrint ?? true,
      createBackup: config.createBackup ?? true,
      includeRawHtml: config.includeRawHtml ?? false,
    };
  }

  /**
   * Save scraped posts to JSON file
   *
   * @param posts - Array of scraped LinkedIn posts
   * @param companySlug - Company identifier
   * @param companyName - Company display name
   * @param metadata - Additional metadata for the scraping session
   * @returns Path to the saved file
   */
  async savePosts(
    posts: LinkedInPost[],
    companySlug: string,
    companyName: string,
    metadata: {
      startTime: Date;
      endTime: Date;
      totalPosts: number;
      version?: string;
    }
  ): Promise<string> {
    // Ensure output directory exists
    await this.ensureDirectory(this.config.outputDir);

    // Generate filename if not provided
    const filename = this.config.filename ?? this.generateFilename(companySlug);
    const filepath = path.join(this.config.outputDir, `${filename}.json`);

    // Create backup if file exists
    if (this.config.createBackup && fs.existsSync(filepath)) {
      await this.createBackupFile(filepath);
    }

    // Prepare output data structure
    const output: StorageOutput = {
      company: {
        name: companyName,
        slug: companySlug,
        url: `https://www.linkedin.com/company/${companySlug}/posts/`,
      },
      metadata: {
        scrapedAt: metadata.endTime.toISOString(),
        totalPosts: metadata.totalPosts,
        version: metadata.version ?? '1.0.0',
        executionTimeMs: metadata.endTime.getTime() - metadata.startTime.getTime(),
      },
      posts: this.config.includeRawHtml ? posts : this.stripRawHtml(posts),
    };

    // Write to temporary file first (atomic write)
    const tempFilepath = `${filepath}.tmp`;

    try {
      const jsonContent = this.config.prettyPrint
        ? JSON.stringify(output, null, 2)
        : JSON.stringify(output);

      await fs.promises.writeFile(tempFilepath, jsonContent, 'utf-8');

      // Rename temp file to final file (atomic operation)
      await fs.promises.rename(tempFilepath, filepath);

      console.log(`[StorageManager] Successfully saved ${posts.length} posts to: ${filepath}`);

      return filepath;

    } catch (error) {
      // Clean up temp file on error
      if (fs.existsSync(tempFilepath)) {
        await fs.promises.unlink(tempFilepath).catch(() => {});
      }

      throw new Error(`Failed to save posts to file: ${error}`);
    }
  }

  /**
   * Save partial results (used during errors or interruptions)
   *
   * @param posts - Array of posts scraped so far
   * @param companySlug - Company identifier
   * @param error - Error that caused partial save
   * @returns Path to the saved file
   */
  async savePartialResults(
    posts: LinkedInPost[],
    companySlug: string,
    error?: Error
  ): Promise<string> {
    const timestamp = new Date();
    const filename = `${companySlug}-partial-${this.getTimestamp()}`;

    const partialData = {
      status: 'partial',
      company: {
        slug: companySlug,
        url: `https://www.linkedin.com/company/${companySlug}/posts/`,
      },
      metadata: {
        scrapedAt: timestamp.toISOString(),
        totalPosts: posts.length,
        partial: true,
        error: error ? {
          message: error.message,
          name: error.name,
          stack: error.stack,
        } : undefined,
      },
      posts: this.stripRawHtml(posts),
    };

    const filepath = path.join(this.config.outputDir, `${filename}.json`);

    await this.ensureDirectory(this.config.outputDir);

    const jsonContent = JSON.stringify(partialData, null, 2);
    await fs.promises.writeFile(filepath, jsonContent, 'utf-8');

    console.log(
      `[StorageManager] Saved partial results (${posts.length} posts) to: ${filepath}`
    );

    return filepath;
  }

  /**
   * Load previously scraped data from file
   *
   * @param filepath - Path to JSON file
   * @returns Parsed scraper output
   */
  async loadPosts(filepath: string): Promise<StorageOutput> {
    try {
      const content = await fs.promises.readFile(filepath, 'utf-8');
      return JSON.parse(content) as StorageOutput;
    } catch (error) {
      throw new Error(`Failed to load posts from ${filepath}: ${error}`);
    }
  }

  /**
   * List all output files in the output directory
   *
   * @returns Array of filenames
   */
  async listOutputFiles(): Promise<string[]> {
    try {
      if (!fs.existsSync(this.config.outputDir)) {
        return [];
      }

      const files = await fs.promises.readdir(this.config.outputDir);
      return files.filter(file => file.endsWith('.json') && !file.endsWith('.backup.json'));

    } catch (error) {
      console.error(`[StorageManager] Error listing output files:`, error);
      return [];
    }
  }

  /**
   * Generate timestamped filename
   *
   * @param companySlug - Company identifier
   * @returns Filename without extension
   */
  private generateFilename(companySlug: string): string {
    const timestamp = this.getTimestamp();
    return `${companySlug}-posts-${timestamp}`;
  }

  /**
   * Get formatted timestamp for filenames
   *
   * @returns Timestamp string (YYYYMMDD-HHMMSS)
   */
  private getTimestamp(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');

    return `${year}${month}${day}-${hours}${minutes}${seconds}`;
  }

  /**
   * Create backup of existing file
   *
   * @param filepath - Path to file to backup
   */
  private async createBackupFile(filepath: string): Promise<void> {
    const backupPath = `${filepath}.backup`;

    try {
      await fs.promises.copyFile(filepath, backupPath);
      console.log(`[StorageManager] Created backup: ${backupPath}`);
    } catch (error) {
      console.warn(`[StorageManager] Failed to create backup:`, error);
    }
  }

  /**
   * Ensure directory exists, create if necessary
   *
   * @param dirPath - Directory path to create
   */
  private async ensureDirectory(dirPath: string): Promise<void> {
    try {
      await fs.promises.mkdir(dirPath, { recursive: true });
    } catch (error) {
      throw new Error(`Failed to create directory ${dirPath}: ${error}`);
    }
  }

  /**
   * Strip raw HTML from posts to reduce file size
   *
   * @param posts - Array of posts
   * @returns Posts without raw HTML
   */
  private stripRawHtml(posts: LinkedInPost[]): LinkedInPost[] {
    return posts.map(post => {
      const { ...postWithoutRaw } = post;
      delete (postWithoutRaw as any).rawHtml;
      return postWithoutRaw;
    });
  }

  /**
   * Get the configured output directory
   */
  getOutputDirectory(): string {
    return this.config.outputDir;
  }

  /**
   * Check if output directory is writable
   */
  async checkWriteAccess(): Promise<boolean> {
    try {
      await this.ensureDirectory(this.config.outputDir);

      // Try to write a test file
      const testFile = path.join(this.config.outputDir, '.write-test');
      await fs.promises.writeFile(testFile, 'test', 'utf-8');
      await fs.promises.unlink(testFile);

      return true;

    } catch (error) {
      console.error(`[StorageManager] No write access to ${this.config.outputDir}:`, error);
      return false;
    }
  }
}

/**
 * Create a storage manager with default settings
 */
export function createStorageManager(config?: StorageConfig): StorageManager {
  return new StorageManager(config);
}
