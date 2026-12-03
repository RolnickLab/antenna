export interface UserPreferences {
  columnSettings: { [tableKey: string]: { [columnKey: string]: boolean } }
  recentIdentifications: {
    details?: string
    label: string
    value: string
  }[]
  /**
   * Fill the boxes along an occurrence's path with each detection's crop, not just an outline.
   * Stored under a new name so that browsers which turned crops on before they were off by default start without them.
   */
  showDetectionCrops?: boolean
  termsMessageSeen?: boolean
}

export interface UserPreferencesContextValues {
  userPreferences: UserPreferences
  setUserPreferences: (userPreferences: UserPreferences) => void
}
