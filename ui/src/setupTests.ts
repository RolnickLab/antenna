import '@testing-library/jest-dom'
import { LocalStorageMock } from 'utils/testHelpers'

Object.defineProperty(window, 'localStorage', { value: new LocalStorageMock() })

jest.mock('axios')

// utils/constants reads Vite's import.meta, which Jest cannot compile. Mocked by path,
// so relative imports of it are covered too. A test can still pass its own factory.
jest.mock('utils/constants', () => jest.requireActual('utils/constantsMock'))
