/**
 * Splitting a large upload into several Gemini requests. A request carries its files inline,
 * base64-encoded, and Gemini takes about 20 MB per request; base64 makes a file a third larger,
 * so the files of one request add up to at most `MAX_BATCH_BYTES`.
 */
export const MAX_BATCH_BYTES = 14 * 1024 * 1024

export interface Batch<T> {
  files: T[]
  /** The position of the batch's first file in the upload, from 0 (to number the pages). */
  start: number
  /** How many questions to ask this batch for. */
  count: number
}

/**
 * Groups the files in their order into batches of at most `maxBytes` each (a file larger than
 * that gets a batch of its own; the caller refuses such files before) and shares `count` out
 * among them by their size, every batch getting at least one question.
 */
export function planBatches<T extends { data: { size: number } }>(
  files: T[],
  count: number,
  maxBytes: number = MAX_BATCH_BYTES,
): Batch<T>[] {
  const groups: { files: T[]; start: number; bytes: number }[] = []
  files.forEach((file, index) => {
    const last = groups.at(-1)
    const size = file.data.size
    if (last && last.bytes + size <= maxBytes) {
      last.files.push(file)
      last.bytes += size
    } else groups.push({ files: [file], start: index, bytes: size })
  })
  const counts = share(
    count,
    groups.map((g) => Math.max(1, g.bytes)),
  )
  return groups.map((g, i) => ({ files: g.files, start: g.start, count: counts[i]! }))
}

/** `total` split by `weights` (largest remainder), each share at least 1 while `total` allows. */
export function share(total: number, weights: number[]): number[] {
  if (weights.length === 0) return []
  const sum = weights.reduce((a, b) => a + b, 0)
  const exact = weights.map((w) => (total * w) / sum)
  const result = exact.map(Math.floor)
  let left = total - result.reduce((a, b) => a + b, 0)
  const byRemainder = exact.map((e, i) => ({ i, r: e - Math.floor(e) })).sort((a, b) => b.r - a.r)
  for (const { i } of byRemainder) {
    if (left <= 0) break
    result[i]!++
    left--
  }
  // Every batch asks for at least one question, taken from the largest share.
  for (let i = 0; i < result.length; i++) {
    if (result[i]! > 0) continue
    const largest = result.indexOf(Math.max(...result))
    if (result[largest]! <= 1) break
    result[largest]!--
    result[i] = 1
  }
  return result
}
