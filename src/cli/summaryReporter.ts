/**
 * Summary Reporter Module
 *
 * Displays comprehensive summary at the end of scraping:
 * - Total posts scraped
 * - Execution time
 * - Success/error statistics
 * - Output file location
 * - Data quality metrics
 */

import type { LinkedInPost } from '../types/index';

export interface ScrapingSummary {
  /**
   * Company information
   */
  company: {
    name: string;
    slug: string;
    url: string;
  };

  /**
   * Scraping statistics
   */
  stats: {
    totalPosts: number;
    uniquePosts: number;
    duplicatesRemoved: number;
    validPosts: number;
    invalidPosts: number;
    errors: number;
    warnings: number;
  };

  /**
   * Timing information
   */
  timing: {
    startTime: Date;
    endTime: Date;
    durationMs: number;
    postsPerMinute: number;
  };

  /**
   * Output information
   */
  output: {
    filepath: string;
    fileSizeBytes?: number;
    format: string;
  };

  /**
   * Engagement statistics
   */
  engagement?: {
    totalLikes: number;
    totalComments: number;
    totalReposts: number;
    avgLikes: number;
    avgComments: number;
    avgReposts: number;
  };

  /**
   * Error details
   */
  errorDetails?: Array<{
    message: string;
    category: string;
    count: number;
  }>;
}

export class SummaryReporter {
  /**
   * Generate and display summary report
   */
  display(summary: ScrapingSummary): void {
    this.printHeader();
    this.printCompanyInfo(summary.company);
    this.printStatistics(summary.stats);
    this.printTiming(summary.timing);

    if (summary.engagement) {
      this.printEngagement(summary.engagement);
    }

    this.printOutput(summary.output);

    if (summary.errorDetails && summary.errorDetails.length > 0) {
      this.printErrors(summary.errorDetails);
    }

    this.printFooter(summary);
  }

  /**
   * Print report header
   */
  private printHeader(): void {
    console.log('');
    console.log('╔═══════════════════════════════════════════════════════════╗');
    console.log('║           SCRAPING SUMMARY REPORT                         ║');
    console.log('╚═══════════════════════════════════════════════════════════╝');
    console.log('');
  }

  /**
   * Print company information
   */
  private printCompanyInfo(company: ScrapingSummary['company']): void {
    console.log('📦 COMPANY INFORMATION');
    console.log('─────────────────────────────────────────────────────');
    console.log(`  Name:     ${company.name}`);
    console.log(`  Slug:     ${company.slug}`);
    console.log(`  URL:      ${company.url}`);
    console.log('');
  }

  /**
   * Print statistics
   */
  private printStatistics(stats: ScrapingSummary['stats']): void {
    console.log('📊 SCRAPING STATISTICS');
    console.log('─────────────────────────────────────────────────────');
    console.log(`  Total Posts Extracted:    ${stats.totalPosts.toLocaleString()}`);

    if (stats.duplicatesRemoved > 0) {
      console.log(`  Duplicates Removed:       ${stats.duplicatesRemoved.toLocaleString()}`);
      console.log(`  Unique Posts:             ${stats.uniquePosts.toLocaleString()}`);
    }

    if (stats.invalidPosts > 0) {
      console.log(`  Valid Posts:              ${stats.validPosts.toLocaleString()}`);
      console.log(`  Invalid Posts:            ${stats.invalidPosts.toLocaleString()}`);
    }

    if (stats.errors > 0) {
      console.log(`  Errors Encountered:       ${stats.errors.toLocaleString()}`);
    }

    if (stats.warnings > 0) {
      console.log(`  Warnings:                 ${stats.warnings.toLocaleString()}`);
    }

    console.log('');
  }

  /**
   * Print timing information
   */
  private printTiming(timing: ScrapingSummary['timing']): void {
    console.log('⏱️  TIMING INFORMATION');
    console.log('─────────────────────────────────────────────────────');
    console.log(`  Start Time:               ${timing.startTime.toLocaleString()}`);
    console.log(`  End Time:                 ${timing.endTime.toLocaleString()}`);
    console.log(`  Total Duration:           ${this.formatDuration(timing.durationMs)}`);
    console.log(`  Scraping Speed:           ${timing.postsPerMinute.toFixed(1)} posts/minute`);
    console.log('');
  }

  /**
   * Print engagement statistics
   */
  private printEngagement(engagement: NonNullable<ScrapingSummary['engagement']>): void {
    console.log('💬 ENGAGEMENT METRICS');
    console.log('─────────────────────────────────────────────────────');
    console.log(`  Total Likes:              ${engagement.totalLikes.toLocaleString()}`);
    console.log(`  Total Comments:           ${engagement.totalComments.toLocaleString()}`);
    console.log(`  Total Reposts:            ${engagement.totalReposts.toLocaleString()}`);
    console.log('');
    console.log(`  Average Likes/Post:       ${engagement.avgLikes.toFixed(1)}`);
    console.log(`  Average Comments/Post:    ${engagement.avgComments.toFixed(1)}`);
    console.log(`  Average Reposts/Post:     ${engagement.avgReposts.toFixed(1)}`);
    console.log('');
  }

  /**
   * Print output information
   */
  private printOutput(output: ScrapingSummary['output']): void {
    console.log('💾 OUTPUT FILE');
    console.log('─────────────────────────────────────────────────────');
    console.log(`  File Path:                ${output.filepath}`);

    if (output.fileSizeBytes !== undefined) {
      console.log(`  File Size:                ${this.formatFileSize(output.fileSizeBytes)}`);
    }

    console.log(`  Format:                   ${output.format}`);
    console.log('');
  }

  /**
   * Print error details
   */
  private printErrors(errors: NonNullable<ScrapingSummary['errorDetails']>): void {
    console.log('⚠️  ERROR SUMMARY');
    console.log('─────────────────────────────────────────────────────');

    errors.forEach(error => {
      console.log(`  [${error.category}] ${error.message} (${error.count}x)`);
    });

    console.log('');
  }

  /**
   * Print footer with success/failure indicator
   */
  private printFooter(summary: ScrapingSummary): void {
    const hasErrors = summary.stats.errors > 0 || summary.stats.invalidPosts > 0;

    if (hasErrors) {
      console.log('⚠️  COMPLETED WITH WARNINGS');
    } else {
      console.log('✅ COMPLETED SUCCESSFULLY');
    }

    console.log('═══════════════════════════════════════════════════════════');
    console.log('');
  }

  /**
   * Format duration in human-readable format
   */
  private formatDuration(ms: number): string {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);

    const parts: string[] = [];

    if (hours > 0) {
      parts.push(`${hours}h`);
    }

    if (minutes % 60 > 0 || hours > 0) {
      parts.push(`${minutes % 60}m`);
    }

    parts.push(`${seconds % 60}s`);

    return parts.join(' ');
  }

  /**
   * Format file size in human-readable format
   */
  private formatFileSize(bytes: number): string {
    const units = ['B', 'KB', 'MB', 'GB'];
    let size = bytes;
    let unitIndex = 0;

    while (size >= 1024 && unitIndex < units.length - 1) {
      size /= 1024;
      unitIndex++;
    }

    return `${size.toFixed(2)} ${units[unitIndex]}`;
  }
}

/**
 * Calculate engagement statistics from posts
 */
export function calculateEngagementStats(posts: LinkedInPost[]): ScrapingSummary['engagement'] {
  if (posts.length === 0) {
    return {
      totalLikes: 0,
      totalComments: 0,
      totalReposts: 0,
      avgLikes: 0,
      avgComments: 0,
      avgReposts: 0,
    };
  }

  let totalLikes = 0;
  let totalComments = 0;
  let totalReposts = 0;

  for (const post of posts) {
    if (post.engagement) {
      totalLikes += post.engagement.likes || 0;
      totalComments += post.engagement.comments || 0;
      totalReposts += post.engagement.reposts || 0;
    }
  }

  return {
    totalLikes,
    totalComments,
    totalReposts,
    avgLikes: totalLikes / posts.length,
    avgComments: totalComments / posts.length,
    avgReposts: totalReposts / posts.length,
  };
}

/**
 * Create and display summary report
 */
export function displaySummary(summary: ScrapingSummary): void {
  const reporter = new SummaryReporter();
  reporter.display(summary);
}

/**
 * Build summary from scraping results
 */
export function buildSummary(
  companyName: string,
  companySlug: string,
  posts: LinkedInPost[],
  startTime: Date,
  endTime: Date,
  outputFilepath: string,
  stats: {
    duplicatesRemoved?: number;
    invalidPosts?: number;
    errors?: number;
    warnings?: number;
  } = {}
): ScrapingSummary {
  const durationMs = endTime.getTime() - startTime.getTime();
  const postsPerMinute = (posts.length / (durationMs / 1000)) * 60;

  return {
    company: {
      name: companyName,
      slug: companySlug,
      url: `https://www.linkedin.com/company/${companySlug}/posts/`,
    },
    stats: {
      totalPosts: posts.length + (stats.duplicatesRemoved || 0),
      uniquePosts: posts.length,
      duplicatesRemoved: stats.duplicatesRemoved || 0,
      validPosts: posts.length - (stats.invalidPosts || 0),
      invalidPosts: stats.invalidPosts || 0,
      errors: stats.errors || 0,
      warnings: stats.warnings || 0,
    },
    timing: {
      startTime,
      endTime,
      durationMs,
      postsPerMinute,
    },
    output: {
      filepath: outputFilepath,
      format: 'JSON',
    },
    engagement: calculateEngagementStats(posts),
  };
}
