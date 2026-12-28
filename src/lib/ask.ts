const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Before the second, third and fourth try. */
const PAUSES = [300, 900, 2000];
/** A busy or broken server is worth asking again. Any other answer is the answer. */
const passing = (status: number) => status === 429 || status >= 500;

/**
 * Reads an address, and asks again when the request gets lost, as happens on a phone. Only for reading: sending
 * something twice is never decided here.
 */
export async function ask(url: string, init?: RequestInit, pauses = PAUSES): Promise<Response> {
  for (let i = 0; ; i++) {
    const last = i >= pauses.length;
    try {
      const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(12_000), ...init });
      if (last || !passing(r.status)) return r;
    } catch (e) {
      if (last) throw e;
    }
    // Not all at the same moment again.
    await wait(pauses[i] * (0.75 + Math.random() / 2));
  }
}
