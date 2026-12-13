// Jest stand-in for CSS modules: each class name resolves to its own key, so tests can
// render components that import styles. See the moduleNameMapper in package.json.
export default new Proxy({}, { get: (_, key) => key })
