import { sleep } from "../utils/delay";
import { createChildLogger } from "../utils/logger";

const log = createChildLogger("jobQueue");

export type JobStatus = "pending" | "running" | "done" | "failed";

export interface JobRecord {
  id: string;
  url: string;
  status: JobStatus;
  attempts: number;
  error?: string;
}

export interface ProgressSnapshot {
  total: number;
  done: number;
  failed: number;
  running: number;
  pending: number;
}

const MAX_PER_HOUR = 30;
const HOUR_MS = 60 * 60 * 1000;

/**
 * Limits how many scrape **starts** occur within a sliding 1-hour window (per process).
 */
export class HourlyRateLimiter {
  private readonly startTimestamps: number[] = [];

  private prune(): void {
    const now = Date.now();
    while (this.startTimestamps.length > 0 && now - this.startTimestamps[0]! > HOUR_MS) {
      this.startTimestamps.shift();
    }
  }

  /** Reserves a slot before starting a scrape; waits if 30 starts occurred in the last hour. */
  public async acquire(): Promise<void> {
    this.prune();
    if (this.startTimestamps.length < MAX_PER_HOUR) {
      this.startTimestamps.push(Date.now());
      return;
    }
    const waitMs = HOUR_MS - (Date.now() - this.startTimestamps[0]!) + 100;
    log.info({ waitMs }, "hourly start rate limit wait");
    await sleep(Math.max(waitMs, 1000));
    return this.acquire();
  }
}

export interface RunJobsOptions {
  concurrency?: number;
  onProgress?: (p: ProgressSnapshot) => void;
}

function emit(jobs: Map<string, JobRecord>, onProgress?: (p: ProgressSnapshot) => void): void {
  if (!onProgress) return;
  let done = 0;
  let failed = 0;
  let running = 0;
  let pending = 0;
  for (const j of jobs.values()) {
    if (j.status === "done") done += 1;
    else if (j.status === "failed") failed += 1;
    else if (j.status === "running") running += 1;
    else pending += 1;
  }
  onProgress({ total: jobs.size, done, failed, running, pending });
}

/**
 * Runs scrape work for many URLs with concurrency, inter-job delay, retries, and hourly start cap.
 */
export async function runScrapeJobs(
  urls: string[],
  worker: (url: string) => Promise<void>,
  options: RunJobsOptions = {},
): Promise<Map<string, JobRecord>> {
  const { default: PQueue } = await import("p-queue");
  const concurrency = options.concurrency ?? Number(process.env.CONCURRENCY ?? 2);
  const onProgress = options.onProgress;
  const queue = new PQueue({ concurrency });
  const limiter = new HourlyRateLimiter();
  const jobs = new Map<string, JobRecord>();
  const delays = [2000, 4000, 8000];

  for (const url of urls) {
    jobs.set(url, { id: url, url, status: "pending", attempts: 0 });
  }
  emit(jobs, onProgress);

  await Promise.all(
    urls.map((url) =>
      queue.add(async () => {
        const job = jobs.get(url)!;
        await limiter.acquire();
        await sleep(3000 + Math.floor(Math.random() * 5000));
        job.status = "running";
        emit(jobs, onProgress);

        for (let attempt = 0; attempt < 3; attempt += 1) {
          job.attempts = attempt + 1;
          try {
            await worker(url);
            job.status = "done";
            job.error = undefined;
            emit(jobs, onProgress);
            return;
          } catch (e) {
            const err = e instanceof Error ? e : new Error(String(e));
            job.error = err.message;
            log.warn({ url, attempt, err: job.error }, "scrape attempt failed");
            if (/captcha|unusual traffic/i.test(job.error)) {
              await sleep(5 * 60 * 1000);
            }
            if (attempt < 2) await sleep(delays[attempt] ?? 8000);
          }
        }
        job.status = "failed";
        emit(jobs, onProgress);
      }),
    ),
  );

  await queue.onIdle();
  return jobs;
}
