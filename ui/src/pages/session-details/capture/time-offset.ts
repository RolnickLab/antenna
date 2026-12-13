import { STRING, translate } from 'utils/language'

/** A gap in time without its sign, as "20 s", "4 min" or "1 h 5 min". */
export const getOffsetLabel = (seconds: number): string => {
  const total = Math.round(Math.abs(seconds))

  if (total < 60) {
    return translate(STRING.TRACK_OFFSET_SECONDS, { count: total })
  }

  const minutes = Math.round(total / 60)

  if (minutes < 60) {
    return translate(STRING.TRACK_OFFSET_MINUTES, { count: minutes })
  }

  return translate(STRING.TRACK_OFFSET_HOURS, {
    hours: Math.floor(minutes / 60),
    minutes: minutes % 60,
  })
}
