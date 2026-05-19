/**
 * Returns a random integer in [min, max] inclusive.
 */
function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Sleeps for the given number of milliseconds.
 * @param ms - Duration in milliseconds
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Random delay using DELAY_MIN / DELAY_MAX from environment (defaults 1500–4000).
 */
export async function humanDelay(): Promise<void> {
  const min = Number(process.env.DELAY_MIN ?? 1500);
  const max = Number(process.env.DELAY_MAX ?? 4000);
  await sleep(randInt(min, max));
}

/**
 * Short jitter between UI actions (500–3000 ms).
 */
export async function actionJitter(): Promise<void> {
  await sleep(randInt(500, 3000));
}
