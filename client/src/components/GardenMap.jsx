import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import pinImage from 'leaflet/dist/images/marker-icon.png'
import pinRetina from 'leaflet/dist/images/marker-icon-2x.png'

const cityCenter = [23.8103, 90.4125]
const pin = L.icon({ iconUrl: pinImage, iconRetinaUrl: pinRetina, iconSize: [25, 41], iconAnchor: [12, 41] })
const noGardens = []

export default function GardenMap({ gardens = noGardens, point, pointName, onPick, onSelect, selectedId }) {
  const container = useRef(null)
  const map = useRef(null)
  const markers = useRef(null)
  const location = useRef(null)

  useEffect(() => {
    const instance = L.map(container.current, { scrollWheelZoom: false }).setView(cityCenter, 12)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(instance)
    map.current = instance
    markers.current = L.layerGroup().addTo(instance)
    location.current = L.layerGroup().addTo(instance)
    const observer = new ResizeObserver(() => instance.invalidateSize())
    observer.observe(container.current)
    return () => {
      observer.disconnect()
      instance.remove()
    }
  }, [])

  useEffect(() => {
    if (!onPick) return
    const instance = map.current
    const pick = ({ latlng }) => {
      const latitude = Number(latlng.lat.toFixed(6))
      const longitude = Number(latlng.wrap().lng.toFixed(6))
      onPick(latitude, longitude)
    }
    instance.on('click', pick)
    return () => instance.off('click', pick)
  }, [onPick])

  useEffect(() => {
    markers.current.clearLayers()
    for (const garden of gardens) {
      const marker = L.marker([garden.latitude, garden.longitude], { icon: pin, alt: garden.name })
      const tooltip = document.createElement('span')
      tooltip.textContent = garden.name
      marker.bindTooltip(tooltip)
      if (onSelect) marker.on('click', () => onSelect(garden._id))
      markers.current.addLayer(marker)
    }
    if (gardens.length) map.current.fitBounds(gardens.map(({ latitude, longitude }) => [latitude, longitude]), { maxZoom: 15, padding: [28, 28] })
  }, [gardens, onSelect])

  const selected = gardens.find((garden) => garden._id === selectedId)
  useEffect(() => {
    if (selected) map.current.setView([selected.latitude, selected.longitude], Math.max(map.current.getZoom(), 15))
  }, [selected])

  const latitude = point?.latitude
  const longitude = point?.longitude
  useEffect(() => {
    location.current.clearLayers()
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 85 || Math.abs(longitude) > 180) return
    const coordinates = [latitude, longitude]
    L.marker(coordinates, { icon: pin, title: pointName ?? 'Selected location', interactive: false, keyboard: false }).addTo(location.current)
    if (!onPick || !map.current.getBounds().contains(coordinates)) map.current.setView(coordinates, onPick ? 14 : 16)
  }, [latitude, longitude, onPick, pointName])

  const label = onPick ? 'Choose a garden location' : pointName ? `Map of ${pointName}` : 'Map of approved gardens'
  return <div ref={container} className={onPick ? 'garden-map location-picker' : 'garden-map'} role="region" aria-label={label} />
}
