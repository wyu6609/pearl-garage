import React, { createContext, useContext } from 'react'
import { ChevronDown, Languages } from 'lucide-react'
import { tourNames } from './routes.js'
import { localization } from './localization.js'

export const LanguageContext = createContext(localization('en'))
export const useLanguage = () => useContext(LanguageContext)

export function LanguageMenu({ value, onChange, label, className = 'garage-language' }) {
  return (
    <label className={className} title={label}>
      <Languages size={18} aria-hidden="true" />
      <span>{tourNames[value]}</span>
      {className === 'garage-language' && <ChevronDown size={14} aria-hidden="true" />}
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {Object.entries(tourNames).map(([id, name]) => (
          <option value={id} lang={id === 'zh' ? 'yue' : id} key={id}>{name}</option>
        ))}
      </select>
    </label>
  )
}
