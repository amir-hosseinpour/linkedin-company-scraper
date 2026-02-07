/**
 * Command-Line Arguments Parser
 *
 * Parses and validates CLI arguments for the LinkedIn scraper:
 * - Company URL or slug
 * - Output path
 * - Optional configuration overrides
 * - Help and version information
 */

export interface ParsedArgs {
  /**
   * Company URL or slug
   */
  companyUrl: string;

  /**
   * Output directory path
   */
  outputPath: string;

  /**
   * Custom output filename (optional)
   */
  filename?: string;

  /**
   * Maximum number of posts to scrape
   */
  maxPosts?: number;

  /**
   * Run in headless mode
   */
  headless: boolean;

  /**
   * Enable verbose logging
   */
  verbose: boolean;

  /**
   * Show help message
   */
  help: boolean;

  /**
   * Show version
   */
  version: boolean;

  /**
   * Path to cookies file
   */
  cookiesFile?: string;

  /**
   * Delay between actions (ms)
   */
  delay?: number;
}

export class ArgsParser {
  /**
   * Parse command-line arguments
   *
   * @param args - Process arguments (typically process.argv.slice(2))
   * @returns Parsed arguments object
   */
  parse(args: string[]): ParsedArgs {
    const parsed: ParsedArgs = {
      companyUrl: '',
      outputPath: './output',
      headless: true,
      verbose: false,
      help: false,
      version: false,
    };

    for (let i = 0; i < args.length; i++) {
      const arg = args[i];

      switch (arg) {
        // Help flag
        case '-h':
        case '--help':
          parsed.help = true;
          break;

        // Version flag
        case '-v':
        case '--version':
          parsed.version = true;
          break;

        // Company URL or slug
        case '-c':
        case '--company':
          parsed.companyUrl = this.getNextArg(args, i, 'company URL');
          i++;
          break;

        // Output path
        case '-o':
        case '--output':
          parsed.outputPath = this.getNextArg(args, i, 'output path');
          i++;
          break;

        // Custom filename
        case '-f':
        case '--filename':
          parsed.filename = this.getNextArg(args, i, 'filename');
          i++;
          break;

        // Max posts
        case '-m':
        case '--max-posts':
          const maxPostsStr = this.getNextArg(args, i, 'max posts');
          parsed.maxPosts = parseInt(maxPostsStr, 10);
          if (isNaN(parsed.maxPosts) || parsed.maxPosts < 1) {
            throw new Error('Max posts must be a positive number');
          }
          i++;
          break;

        // Headless mode toggle
        case '--no-headless':
        case '--headed':
          parsed.headless = false;
          break;

        // Verbose logging
        case '--verbose':
          parsed.verbose = true;
          break;

        // Cookies file
        case '--cookies':
          parsed.cookiesFile = this.getNextArg(args, i, 'cookies file');
          i++;
          break;

        // Delay
        case '-d':
        case '--delay':
          const delayStr = this.getNextArg(args, i, 'delay');
          parsed.delay = parseInt(delayStr, 10);
          if (isNaN(parsed.delay) || parsed.delay < 0) {
            throw new Error('Delay must be a non-negative number');
          }
          i++;
          break;

        // Unknown flag
        default:
          if (arg.startsWith('-')) {
            throw new Error(`Unknown option: ${arg}. Use --help for usage information.`);
          } else {
            // Treat as company URL if not set yet
            if (!parsed.companyUrl) {
              parsed.companyUrl = arg;
            }
          }
      }
    }

    return parsed;
  }

  /**
   * Validate parsed arguments
   *
   * @param args - Parsed arguments
   * @throws Error if validation fails
   */
  validate(args: ParsedArgs): void {
    // Skip validation if showing help or version
    if (args.help || args.version) {
      return;
    }

    // Company URL is required
    if (!args.companyUrl) {
      throw new Error(
        'Company URL or slug is required. Use --company <url> or provide as first argument.'
      );
    }

    // Validate output path
    if (!args.outputPath) {
      throw new Error('Output path is required.');
    }
  }

  /**
   * Get the next argument value
   */
  private getNextArg(args: string[], index: number, name: string): string {
    const nextIndex = index + 1;
    if (nextIndex >= args.length || args[nextIndex].startsWith('-')) {
      throw new Error(`Missing value for --${name}`);
    }
    return args[nextIndex];
  }

  /**
   * Display help message
   */
  getHelpMessage(): string {
    return `
LinkedIn Company Posts Scraper

USAGE:
  bun run src/index.ts [OPTIONS] <company-url>

ARGUMENTS:
  <company-url>          LinkedIn company URL or slug (e.g., "acme-corp" or full URL)

OPTIONS:
  -c, --company <url>    Company URL or slug (alternative to positional argument)
  -o, --output <path>    Output directory path (default: ./output)
  -f, --filename <name>  Custom output filename (without extension)
  -m, --max-posts <n>    Maximum number of posts to scrape (default: unlimited)
  -d, --delay <ms>       Delay between actions in milliseconds (default: 2000)
  --cookies <file>       Path to cookies file (default: from .env)
  --no-headless          Run browser in visible mode (for debugging)
  --verbose              Enable verbose logging
  -h, --help             Show this help message
  -v, --version          Show version information

EXAMPLES:
  # Scrape posts from a company (using slug)
  bun run src/index.ts acme-corp

  # Scrape with custom output path
  bun run src/index.ts --company acme-corp --output ./my-data

  # Limit to 50 posts with custom filename
  bun run src/index.ts acme-corp --max-posts 50 --filename company-posts

  # Run in visible mode for debugging
  bun run src/index.ts acme-corp --no-headless --verbose

ENVIRONMENT VARIABLES:
  LINKEDIN_COOKIES       LinkedIn authentication cookies (required)

For more information, see the README.md file.
`;
  }

  /**
   * Display version information
   */
  getVersionMessage(): string {
    return 'LinkedIn Company Posts Scraper v1.0.0';
  }
}

/**
 * Parse command-line arguments
 *
 * @param args - Process arguments (process.argv.slice(2))
 * @returns Parsed and validated arguments
 */
export function parseArgs(args: string[]): ParsedArgs {
  const parser = new ArgsParser();
  const parsed = parser.parse(args);

  // Handle help and version flags
  if (parsed.help) {
    console.log(parser.getHelpMessage());
    process.exit(0);
  }

  if (parsed.version) {
    console.log(parser.getVersionMessage());
    process.exit(0);
  }

  // Validate arguments
  parser.validate(parsed);

  return parsed;
}

/**
 * Extract company slug from URL or slug string
 *
 * @param input - Company URL or slug
 * @returns Company slug
 */
export function extractCompanySlug(input: string): string {
  // If already a slug (no slashes), return as-is
  if (!input.includes('/') && !input.includes('.')) {
    return input;
  }

  // Try to extract from URL
  const patterns = [
    /linkedin\.com\/company\/([^/?#]+)/i,
    /\/company\/([^/?#]+)/i,
  ];

  for (const pattern of patterns) {
    const match = input.match(pattern);
    if (match) {
      return match[1];
    }
  }

  // If no pattern matches, assume it's a slug
  return input.split('/').pop()?.split('?')[0] || input;
}

/**
 * Build full LinkedIn company posts URL from slug
 *
 * @param slug - Company slug
 * @returns Full LinkedIn URL
 */
export function buildCompanyUrl(slug: string): string {
  return `https://www.linkedin.com/company/${slug}/posts/?feedView=all`;
}
