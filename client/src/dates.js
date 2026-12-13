export const dateInput = (date = new Date()) => gardenDateTimeInput(date).slice(0, 10)
export const calendarDate = (date) => new Date(date).toLocaleDateString(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

export const months = Array.from({ length: 12 }, (_, index) => new Date(Date.UTC(2020, index, 1))
  .toLocaleDateString(undefined, { month: 'long', timeZone: 'UTC' }))

const dhakaDateTime = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dhaka',
})

export const gardenDateTime = (value) => dhakaDateTime.format(new Date(value))
export const gardenDateTimeInput = (date = new Date()) => new Date(Number(date) + 6 * 3600000).toISOString().slice(0, 16)
