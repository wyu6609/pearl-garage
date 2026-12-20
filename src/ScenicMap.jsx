import React from 'react'
import {
  approachLength,
  bridgeAt,
  centralAt,
  cityAt,
  coneyAt,
  downtownAt,
  jerseyAt,
  meadowsAt,
  mergeAt,
  narrowsAt,
  palisadesAt,
  parkwayAt,
  portAt,
  routeLength,
  shoreAt,
  suburbsAt,
  tunnelAt,
  turnAt,
  walkAt,
} from './drive/route'

// A diagram, with extra room for the short city streets. Interpolate within
// each leg so the dot reaches the crossing when the car actually does.
const stations = [
  [0, 106, 146],
  [narrowsAt, 146, 146],
  [coneyAt, 184, 160],
  [parkwayAt, 206, 160],
  [parkwayAt + 1050, 220, 146],
  [parkwayAt + 1630, 220, 125],
  [bridgeAt, 192, 97],
  [downtownAt, 166, 97],
  [approachLength + cityAt, 188, 53],
  [approachLength + centralAt, 205, 19],
  [approachLength + centralAt + 320, 187, 19],
  [approachLength + tunnelAt, 157, 79],
  [approachLength + jerseyAt, 115, 79],
  [approachLength + walkAt, 115, 48],
  [approachLength + turnAt, 92, 25],
  [approachLength + suburbsAt, 41, 25],
  [approachLength + mergeAt, 16, 50],
  [shoreAt, 16, 142],
  [shoreAt + 800, 28, 142],
  [portAt, 46, 124],
  [meadowsAt, 46, 65],
  [palisadesAt, 66, 45],
  [palisadesAt + 830, 82, 61],
  [palisadesAt + 2440, 82, 122],
  [routeLength, 106, 146],
]
const points = stations.map(([, x, y]) => x + ',' + y)
const route = points.join(' ')
const miles = (m) => (m / 1609.344).toFixed(1)

function Loop() {
  return (
    <>
      <defs>
        <pattern
          id="drive-blocks"
          width="11"
          height="18"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(26.5)"
        >
          <path d="M0 18V0H11" fill="none" stroke="#d1e5ff" strokeOpacity=".14" />
        </pattern>
        <path
          id="drive-land"
          d="M0 0H155L136 37 122 70 123 85 110 113 104 118 109 124 121 125 135 140 121 157 80 176 48 176 61 134 55 120 51 143 31 159 0 160Z M182 0H224L187 73 181 98 164 109 154 99 158 73Z M324 25V168L286 164 245 171 221 164 180 167 166 155 200 147 183 114 192 91 217 75 226 46 257 35 286 46Z"
        />
      </defs>
      <use href="#drive-land" fill="#273645" />
      <use href="#drive-land" fill="url(#drive-blocks)" />
      <path
        fill="#376455"
        d="M201 11L211 16 196 46 186 41Z M214 121L228 112 233 130 218 136Z M59 45L75 37 90 55 86 74 77 70Z"
      />
      <g fill="none" strokeLinejoin="round">
        <polyline points={route} stroke="#101b26" strokeWidth="7" />
        <polyline points={route} stroke="#98acbb" strokeWidth="3.5" />
      </g>
    </>
  )
}

export function ScenicMap({ distance = 0 }) {
  const lap = distance % routeLength
  const next = stations.findIndex(([s]) => s > lap)
  const [from, x, y] = stations[next - 1]
  const [to, endX, endY] = stations[next]
  const t = (lap - from) / (to - from)
  const px = x + (endX - x) * t
  const py = y + (endY - y) * t
  return (
    <section className="drive-map" id="drive-map" aria-label="Scenic route map">
      <div>
        <b>Scenic loop</b>
        <span>
          {miles(lap)} / {miles(routeLength)} mi
        </span>
      </div>
      <svg viewBox="0 0 324 180" aria-label="New York and New Jersey route diagram" role="img">
        <Loop />
        <polyline
          points={points.slice(0, next).join(' ') + ' ' + px + ',' + py}
          stroke="#66e3fc"
          strokeLinejoin="round"
          strokeWidth="3.5"
          fill="none"
        />
        {[1, 2, 5, 7, 8, 9, 12, 14, 16, 17, 19, 20, 21].map((i) => (
          <circle
            key={i}
            cx={stations[i][1]}
            cy={stations[i][2]}
            r="3.1"
            fill="white"
            stroke="#172736"
            strokeWidth="1.5"
          />
        ))}
        <g
          fill="#f1f6fc"
          fontWeight="650"
          fontSize="11.75"
          stroke="#172736"
          strokeWidth="3"
          paintOrder="stroke"
          strokeLinejoin="round"
        >
          <text x="36" y="15">
            New Jersey
          </text>
          <text x="22" y="61">
            I-80
          </text>
          <text x="89" y="96">
            Jersey City
          </text>
          <text x="9" y="172">
            Jersey Shore
          </text>
          <text x="138" y="57" textAnchor="middle" fontSize="10">
            Holland
            <tspan x="138" dy="11">
              Tunnel
            </tspan>
          </text>
          <text x="217" y="23">
            Central Park
          </text>
          <text x="201" y="57">
            Midtown
          </text>
          <text x="202" y="91">
            Brooklyn Bridge
          </text>
          <text x="232" y="129">
            Brooklyn
          </text>
          <text x="222" y="165">
            Coney Island
          </text>
          <text x="111" y="169">
            Narrows
          </text>
        </g>
        <circle cx={px} cy={py} r="11" fill="#ff4959" opacity=".36" />
        <circle cx={px} cy={py} r="5.6" fill="#ee2338" stroke="white" strokeWidth="2.4" />
      </svg>
    </section>
  )
}
