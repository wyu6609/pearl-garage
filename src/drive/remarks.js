import { highwayRate } from './entrance.js'

// Each clip points to a time range in public/audio/remarks-<track>.mp3, in seconds.
const clip = (track, offset, duration, text) => ({ track, offset, duration, text })

// Short bits of overheard traffic, separate from the long arrival stories.
// The second line, when present, is Pearl's driver answering the first.
const remarks = {
  exit: [
    clip(1, 0.08, 2.77, 'That’s our exit. Everybody act local.'),
    clip(1, 2.93, 3.3, 'I put the blinker on. That’s my opening argument.'),
    clip(1, 6.31, 2.44, 'Midtown. I hope you brought parking money.'),
    clip(1, 8.83, 3.29, 'I know a shortcut. It takes twelve minutes longer.'),
  ],
  city: [
    clip(1, 12.2, 4.0, 'That parking space is eighty dollars. Does it come with the building?'),
    clip(1, 16.28, 3.75, 'I can smell the bagels. We’re pulling over. Emotionally.'),
    clip(1, 20.11, 3.48, 'The light’s been green for half a second. Where’s my honk?'),
    clip(1, 23.67, 3.78, 'Oh, wonderful. A van with diplomatic hazard lights.'),
    clip(1, 27.53, 2.86, 'Three blocks, six coffee shops. Good odds.'),
  ],
  harbor: [
    clip(1, 30.47, 4.24, 'Lady Liberty’s had her hand up forever. Still can’t get a cab.'),
    clip(1, 34.79, 4.22, 'Statue of Liberty on the left. She gets the best parking spot.'),
  ],
  bridge: [
    clip(2, 0.08, 3.42, 'Brooklyn Bridge. Nobody tell my mum I looked down.'),
    clip(2, 3.58, 4.3, 'Those cables are doing a lot more work than the guy in the left lane.'),
  ],
  coney: [
    clip(2, 7.96, 3.74, 'The carousel horses are getting better mileage than we are.'),
    clip(2, 11.78, 3.35, 'One lap on the Wonder Wheel, then we split a hot dog.'),
  ],
  park: [
    clip(2, 15.21, 3.93, 'Those horses get a whole lane. We barely get a turn signal.'),
    clip(2, 19.22, 3.95, 'We finally found a place to park. It’s called Central Park.'),
  ],
  coast: [
    clip(2, 23.25, 3.93, 'I can smell the ocean. Or somebody’s got fries and vinegar.'),
    clip(2, 27.26, 3.97, 'Somewhere on this beach there’s still a flip-flop with my name on it.'),
  ],
  waterfront: [
    clip(2, 31.31, 3.53, 'That ferry left after us. It’s already on its way back.'),
    clip(2, 34.92, 3.63, 'That clock’s big enough to tell me I’m late from Manhattan.'),
  ],
  downtown: [
    clip(3, 0.08, 3.69, 'There’s One World Trade. My neck hurts just looking at it.'),
    clip(3, 3.85, 4.11, 'I can see the top of the tower. Still can’t see a parking space.'),
  ],
  tunnel: [
    clip(3, 8.04, 3.91, 'We’re under the Hudson and somehow still behind the same van.'),
    clip(3, 12.03, 3.27, 'Somebody honked ten seconds ago. Still hearing it.'),
    clip(3, 15.38, 3.2, 'Look at that. A whole tunnel full of brake lights.'),
  ],
  jersey: [
    clip(3, 18.66, 3.45, 'Four petrol stations and I picked the expensive one.'),
    clip(3, 22.19, 3.36, 'Back in Jersey City. I can almost smell the pizza.'),
    clip(3, 25.63, 2.99, 'There’s Chase. I might need a loan for the tolls.'),
  ],
  suburb: [
    clip(3, 28.7, 3.75, 'Listen to that. Somebody’s mowing a lawn I can’t afford.'),
    clip(3, 32.53, 3.67, 'Two cars in the driveway and a garage full of boxes.'),
    clip(3, 36.28, 3.47, 'Every house has a basketball hoop. Where’s the league?'),
    clip(4, 0.08, 3.28, 'We’re ten minutes out of town and I miss the bagels.'),
  ],
  merge: [
    clip(4, 3.44, 2.99, 'That gap was bigger before I put my blinker on.'),
    clip(4, 6.51, 2.98, 'Come on, let me in. I brought my own petrol.'),
    clip(4, 9.57, 2.46, 'A courtesy wave costs nothing, mate.'),
    clip(4, 12.11, 2.9, 'Thank you for letting me in. I take it all back.'),
  ],
  highway: [
    clip(4, 15.09, 3.33, 'We’ve passed each other three times. Are we friends now?'),
    clip(4, 18.5, 3.42, 'Mate, pick a lane. Any one of these lovely lanes.'),
    clip(4, 22.0, 2.98, 'You’re so close I can read your tyre pressure.'),
    clip(4, 25.06, 3.51, 'All that horsepower, just to get here at the same time.'),
    clip(4, 28.65, 3.24, 'That was my following distance. Glad you liked it.'),
    clip(4, 31.97, 3.41, 'I’m saving fuel. Apparently that’s controversial.'),
    clip(4, 35.46, 3.64, 'If you’re going to ride my bumper, at least chip in for tolls.'),
  ],
  rain: [
    clip(5, 0.08, 3.81, 'Wipers on. Suddenly everybody’s a submarine captain.'),
    clip(5, 3.97, 3.31, 'I washed Pearl yesterday. Of course it’s raining.'),
  ],
  other: [
    [
      clip(5, 7.36, 3.17, 'Hey, easy on the brakes! My coffee’s got no lid!'),
      clip(5, 10.61, 1.97, 'That sounds like a lid problem.'),
    ],
    [
      clip(5, 12.66, 1.9, 'You gonna use that gap or rent it out?'),
      clip(5, 14.64, 1.93, 'I’m waiting for a better offer.'),
    ],
    [
      clip(5, 16.65, 1.64, 'Nice blinker! You selling it?'),
      clip(5, 18.37, 1.52, 'Only used it twice.'),
    ],
    [
      clip(5, 19.97, 2.32, 'Hey, Pearl! The gas pedal’s on the right!'),
      clip(5, 22.37, 1.47, 'Thank you, Professor.'),
    ],
    [clip(5, 23.92, 2.44, 'Come on, I’ve got groceries melting back here!')],
    [clip(5, 26.44, 2.08, 'Hey! Save some road for the rest of us!')],
    [clip(5, 28.6, 1.96, 'Buddy, I’m getting older back here!')],
    [clip(5, 30.64, 1.86, 'Move it! The light’s green in my heart!')],
  ],
  stopped: [
    [
      clip(5, 32.58, 2.51, 'Come on! I’ve seen this light change seasons!'),
      clip(5, 35.17, 1.97, 'We’ve been here nine seconds.'),
    ],
    [clip(5, 37.22, 1.73, 'Hey, I was young when we got here!')],
    [clip(5, 39.03, 2.56, 'Great. The guy walking his dog just passed me again.')],
    [
      clip(6, 0.08, 1.37, 'Buddy, we moving today?'),
      clip(6, 1.53, 3.41, 'Soon as the entire cast of Broadway gets across.'),
    ],
    [clip(6, 5.02, 3.05, 'That pigeon’s made it three blocks. We’ve made it six feet.')],
    [
      clip(6, 8.15, 1.27, 'I should’ve taken the train!'),
      clip(6, 9.5, 1.59, 'You’d miss my company.'),
    ],
  ],
  cab: [
    [clip(6, 11.17, 2.68, 'Hey! I get paid by the mile, not the scenery!')],
    [clip(6, 13.93, 1.96, 'You sightseeing? I can give you a receipt!')],
    [clip(6, 15.97, 1.23, 'Buddy, my meter’s running!'), clip(6, 17.28, 1.39, 'So’s my patience.')],
    [
      clip(6, 18.75, 1.84, 'Who taught you to drive, the subway?'),
      clip(6, 20.67, 1.71, 'It was a very short course.'),
    ],
  ],
}
const tracks = new Set(
  Object.values(remarks)
    .flat(2)
    .map((cue) => cue.track),
)
export function syncRemarks(drive, sound) {
  sound.prepareRemarks(tracks)
  const line = drive.remark
  if (line) sound.remark(line, (drive.elapsed - line.start) / highwayRate)
}

const decks = new Map()
function draw(key) {
  let deck = decks.get(key)
  if (!deck?.length) {
    deck = remarks[key].slice()
    decks.set(key, deck)
  }
  return deck.splice(Math.floor(Math.random() * deck.length), 1)[0]
}

export function newConversation() {
  return { next: 12 + Math.random() * 4, neighbor: false, reply: null }
}

function nearby(d) {
  let best,
    closest = 26
  for (const car of d.spots) {
    if (car.hidden || car.y > 2 || car.speed <= 0 || Math.abs(car.yaw - d.yaw) > 0.45) continue
    const side = car.z - d.offset
    if (Math.abs(side) > 8 || Math.abs(side) < 2.6) continue
    const range = Math.hypot(car.x, side)
    if (range < closest) {
      closest = range
      best = car
    }
  }
  return best
}

function topic(d) {
  if (d.turnLight) return 'city'
  if (d.routeLabel === 'Holland Tunnel') return 'tunnel'
  if (d.conditions.rain > 0.4 && Math.random() < 0.38) return 'rain'
  switch (d.routeLabel) {
    case 'Statue of Liberty':
      return 'harbor'
    case 'Coney Island':
      return 'coney'
    case 'Columbus Circle':
    case 'Central Park South':
      return 'park'
    case 'Sandy Hook':
    case 'Jersey Shore':
      return 'coast'
    case 'Exchange Place':
    case 'Hudson waterfront':
      return 'waterfront'
    case 'Brooklyn Bridge':
      return 'bridge'
    case 'One World Trade Center':
      return 'downtown'
    case 'Jersey City':
      return 'jersey'
    case 'NYC exit':
      return 'exit'
    case 'Midtown':
      return 'city'
    case 'Suburbs':
      return 'suburb'
    case 'Merging':
    case 'I-80 ramp':
      return 'merge'
    default:
      return 'highway'
  }
}

export function updateRemarks(d, sound) {
  const chat = d.chat
  if (!chat || d.paused || d.intro) return
  if (d.remark && d.elapsed >= d.remark.until) {
    sound?.endRemark()
    d.remark = null
  }
  if (d.remark) return
  const light = d.intersection
  const stopped = light?.active && light.walk >= 0.23 && !light.heard && !chat.reply
  if (!stopped && (d.elapsed < chat.next || (d.mph < 12 && !chat.reply))) return
  const other = (stopped || chat.neighbor) && nearby(d)
  if (stopped) {
    if (!other) return
    light.heard = true
  }
  // Let a car actually pull alongside before it pipes up.
  if (chat.neighbor && !other && d.elapsed < chat.next + 6) return
  const cab = other && other.kind === 'car' && other.style === 12
  const [cue, reply] = other
    ? draw(stopped ? 'stopped' : cab ? 'cab' : 'other')
    : [chat.reply ?? draw(topic(d))]
  const seconds = Math.max(3.1, cue.duration + 0.4)
  const line = {
    speaker: other ? (cab ? 'Cab driver' : 'Other driver') : 'Driver',
    ...cue,
    pan: other ? Math.sign(d.offset - other.z) * 0.54 : 0,
    honk: !!other && (stopped || Math.random() < 0.4),
    start: d.elapsed,
    until: d.elapsed + seconds * highwayRate,
  }
  chat.neighbor = !other && !chat.reply
  chat.reply = reply && Math.random() < 0.6 ? reply : null
  chat.next = chat.reply ? line.until + 0.46 : d.elapsed + 23 + Math.random() * 9
  d.remark = line
  sound?.remark(line)
}
