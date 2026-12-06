export const dateInput = (date = new Date()) => date.toISOString().slice(0, 10)
export const calendarDate = (date) => new Date(date).toLocaleDateString(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

export const months = Array.from({ length: 12 }, (_, index) => new Date(Date.UTC(2020, index, 1))
  .toLocaleDateString(undefined, { month: 'long', timeZone: 'UTC' }))
