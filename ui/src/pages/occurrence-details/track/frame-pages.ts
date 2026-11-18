// Enough detections to scan at a glance; a long occurrence pages instead of running on.
export const FRAMES_PER_PAGE = 20

export const getPageCount = (total: number) =>
  Math.max(1, Math.ceil(total / FRAMES_PER_PAGE))

/** The page holding a frame, so a link to one detection opens where it is. */
export const getPageOf = (frameIndex: number) =>
  frameIndex >= 0 ? Math.floor(frameIndex / FRAMES_PER_PAGE) : 0

/** 1-based positions of a page's first and last frames, for "detections i–j of N". */
export const getPageRange = (page: number, total: number) => ({
  start: Math.min(page * FRAMES_PER_PAGE + 1, total),
  end: Math.min((page + 1) * FRAMES_PER_PAGE, total),
})
