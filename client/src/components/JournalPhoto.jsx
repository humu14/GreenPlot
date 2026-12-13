import { useState } from 'react'

function sampleFor(crop) {
  if (/tomato/i.test(crop)) return 'tomato'
  if (/chill?i|pepper/i.test(crop)) return 'chili'
  if (/amaranth|spinach/i.test(crop)) return 'greens'
  return 'community'
}

export default function JournalPhoto({ src, crop, className }) {
  const [failed, setFailed] = useState(null)
  if (src && failed !== src) {
    return <img className={className} src={src} alt={crop} onError={() => setFailed(src)} />
  }
  return (
    <span className="journal-sample">
      <img className={className} src={`/api/journals/samples/${sampleFor(crop)}`} alt="" />
      <span title={src ? 'Original unavailable' : 'No photo uploaded'}>Sample</span>
    </span>
  )
}
