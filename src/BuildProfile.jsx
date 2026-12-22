import React from 'react'
import { normalizePaint, paintIsLight } from './paint.js'

function Wheel({ x, sport, lifted }) {
  const radius = lifted ? 14 : 12
  return (
    <g transform={`translate(${x} ${80 - radius})`}>
      <circle r={radius} fill="#171b21" />
      {lifted && <circle r="14" fill="none" stroke="#242932" strokeDasharray="3 2" />}
      <g transform={`scale(${sport ? 1.4 : 1})`}>
        <circle r="7.4" fill="#101318" stroke="#737b85" strokeWidth="1.25" />
        {sport && <path fill="#417ef4" d="M3-4h2v7H3z" />}
        {[0, 72, 144, 216, 288].map((a) => (
          <path key={a} transform={`rotate(${a})`} d="M0 0l-1-7h2z" fill="#58606a" />
        ))}
        <circle r="1.6" fill="#cfd4d9" />
      </g>
    </g>
  )
}

export function BuildProfile({ build }) {
  const { sport, wheels, roof, hitch, spoiler, ditch, grille, guard, lit } = build
  const paint = normalizePaint(build.paint)
  // Reverse the reflections and panel lines for dark paint at thumbnail size.
  const contrast = paintIsLight(paint) ? '#192e46' : '#ffffff'
  return (
    <svg width="82" height="42" viewBox={hitch === 'trailer' ? '0 -18 297 132' : '0 0 178 90'} aria-hidden="true" fill="#21262d" strokeLinejoin="round">
      <ellipse cx="85" cy="80" rx="76" ry="3" fill="#1a202c" opacity=".12" />
      <g transform={`translate(0 ${sport ? 6 : wheels ? -5 : 0})`}>
        <path d="M9 67l-1-13 4-7 10-3 26-4 20-13q5-3 14-3h50l10 2-4 4 14 13 1 13 4 4-2 7-14 4-117 1z"
          fill={paint} stroke="#192e46" strokeOpacity=".52" strokeWidth="1.7" />
        <path fill={contrast} fillOpacity=".18" d="M10 52l20-5 32-2 86-4-17 6-36 4-39-3-17 3zm41 7l15 5 46-7-2 11H53z" />
        <path fill="#fff" fillOpacity=".42" d="M17 47l32-6 83 1-78 2z" />
        <path d="M46 41l23-14q5-2 12-2h46l-1 2H80q-6 0-10 3L54 41zm11 0 16-11 5-1h42l11 9-4 3zM135 29h5l13 14h-6z" />
        <path d="M63 39l14-9h10l-7 9zm32-9h16l-6 9H94z" fill="#424d59" />
        <path d="M91 28v14m24-14v14" stroke="#101217" strokeWidth="3" />
        <path d="M59 43l-1 5 2 19m30-25-1 25m26-25 1 6-9 18" fill="none" stroke={contrast} strokeOpacity=".4" strokeWidth="1.2" />
        <path d="M55 39q0-5 7-3l3 5-5 2zM78 46h8v2h-8zm25-1h8v2h-8zM10 49l14-3-6 6H9zm-1 8h6l-2 6H9z" />
        <path d="M12 49l9-2-4 3h-6z" fill="#c7e1ef" />
        <path d="M152 42l-12 1-9 6 15-1 7-2z" fill="#db1d33" stroke="#851927" strokeWidth="1" />
        <path d="M8 64l12 1 5-11 7-3h13l6 4 5 12 53-1 5-12 7-3h13l7 4 4 9 12-3-2 7-14 4-28 1-60 1-31-1-14-4z" />
        <path d="M55 69l53-1M10 67l9 2m128-3 6-2" stroke="#747d87" strokeWidth="1.6" />
        {sport && <path d="M7 68l16 2v5H4zm43 3 63-1 2 6H49zm90-2 18-4-1 6-16 4z" />}
        {spoiler && <path d="M130 26l17-2-5 5h-9z" />}
        {ditch && <path d="M43 41v-7h6v7z" fill={lit ? '#fda62d' : '#222'} stroke="#191d21" />}
        {grille && <path d="M7 51h7l-1 4H6z" fill={lit ? '#ffaf1c' : '#694c37'} stroke="#292e36" />}
        {guard && (
          <g>
            <path d="M9 57H4v8l13-3m-12 3 5 5h10" fill="none" stroke="#15181d" strokeWidth="3" />
            <path d="M6 59h4v3H6z" fill={lit ? '#f3fbff' : '#6d7682'} />
            <circle cx="5" cy="68" r="2.3" fill="#d51c2e" />
          </g>
        )}
        {roof !== 'none' && <path d="M63 21h76v3H63zM74 19h7v5h-7zm47 0h7v5h-7z" />}
        {roof === 'box' && <path d="M36 16Q54 7 103 8l34 3-3 7-25 2H54z" />}
        {(roof === 'tent' || roof === 'rack') && (
          <g>
            <path d="M57 16h82v5H61z" />
            <path d="M59 17h10" stroke={lit ? '#ffa62d' : '#6b7178'} strokeWidth="3" />
          </g>
        )}
        {roof === 'tent' && (
          <g>
            <path d="M77 11h5v6h-5zm39 0h5v6h-5zM62 14l5-7h69l1 7z" />
            <path d="M67 12l2-3h64v3z" fill="#998c73" />
          </g>
        )}
        {roof === 'rack' && (
          <g>
            <path d="M72 8h28v8H72zm32 2h26v6h-26z" />
            <rect x="116" y="29" width="11" height="13" rx="2" fill="#ce2630" />
          </g>
        )}
        {hitch === 'trailer' && (
          <g transform={`translate(0 ${sport ? -6 : wheels ? 5 : 0})`}>
            <path d="M153 68h134v-4H153z"/>
            <path d="M193 64V17q0-9 10-9h84v56z" fill="#f9fafc" stroke="#7c8691" strokeWidth="2"/>
            <path d="M194 29h92v17h-92z" fill="#f06425"/>
            <path d="M197 54h85v4h-85z" fill="#bbb"/>
            <text x="199" y="25" fontSize="14" fontWeight="900">U-HAUL</text>
            <circle cx="247" cy="69" r="11"/><circle cx="247" cy="69" r="6" fill="white"/>
          </g>
        )}
        {(hitch === 'bikes' || hitch === 'spare') && <path d="M151 66h11V40h4v30h-15z" />}
        {hitch === 'spare' && <rect x="159" y="36" width="13" height="30" rx="4" stroke="#50565d" strokeDasharray="3 2" />}
        {hitch === 'bikes' && (
          <g fill="none" stroke="#161a1e" strokeWidth="2.6">
            <ellipse cx="155" cy="53" rx="5" ry="11" />
            <ellipse cx="171" cy="53" rx="5" ry="11" />
            <path d="M155 53l4-16h10l2 16-10-5 8-11m-8 11-2-11" stroke="#247bb4" />
            <path d="M155 32h6l-2 6m10 1v-8h4" />
          </g>
        )}
      </g>
      <Wheel x={38} sport={sport} lifted={wheels} />
      <Wheel x={127} sport={sport} lifted={wheels} />
    </svg>
  )
}
