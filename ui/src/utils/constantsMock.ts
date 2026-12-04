// Jest stand-in for utils/constants, which reads Vite's import.meta and so cannot be
// compiled by Jest. See src/setupTests.ts. Values a test relies on
// are copied from utils/constants.ts; a test that needs more can extend this module.
export const APP_ROUTES = new Proxy({}, { get: () => () => '' })

export const SCORE_THRESHOLDS = {
  WARNING: 0.8,
  ALERT: 0.6,
}
