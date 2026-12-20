// Short bits of overheard traffic, separate from the long arrival stories.
// The second line, when present, is Pearl's driver answering the first.
const remarks = {
  exit: [
    'That’s our exit. Everybody act local.',
    'I put the blinker on. That’s my opening argument.',
    'Midtown. I hope you brought parking money.',
    'I know a shortcut. It takes twelve minutes longer.',
  ],
  city: [
    'That parking space is eighty dollars. Does it come with the building?',
    'I can smell the bagels. We’re pulling over. Emotionally.',
    'The light’s been green for half a second. Where’s my honk?',
    'Oh, wonderful. A van with diplomatic hazard lights.',
    'Three blocks, six coffee shops. Good odds.',
  ],
  harbor: [
    'Lady Liberty’s had her hand up forever. Still can’t get a cab.',
    'Statue of Liberty on the left. She gets the best parking spot.',
  ],
  bridge: [
    'Brooklyn Bridge. Nobody tell my mum I looked down.',
    'Those cables are doing a lot more work than the guy in the left lane.',
  ],
  coney: [
    'The carousel horses are getting better mileage than we are.',
    'One lap on the Wonder Wheel, then we split a hot dog.',
  ],
  park: [
    'Those horses get a whole lane. We barely get a turn signal.',
    'We finally found a place to park. It’s called Central Park.',
  ],
  coast: [
    'I can smell the ocean. Or somebody’s got fries and vinegar.',
    'Somewhere on this beach there’s still a flip-flop with my name on it.',
  ],
  waterfront: [
    'That ferry left after us. It’s already on its way back.',
    'That clock’s big enough to tell me I’m late from Manhattan.',
  ],
  downtown: [
    'There’s One World Trade. My neck hurts just looking at it.',
    'I can see the top of the tower. Still can’t see a parking space.',
  ],
  tunnel: [
    'We’re under the Hudson and somehow still behind the same van.',
    'Somebody honked ten seconds ago. Still hearing it.',
    'Look at that. A whole tunnel full of brake lights.',
  ],
  jersey: [
    'Four petrol stations and I picked the expensive one.',
    'Back in Jersey City. I can almost smell the pizza.',
    'There’s Chase. I might need a loan for the tolls.',
  ],
  suburb: [
    'Listen to that. Somebody’s mowing a lawn I can’t afford.',
    'Two cars in the driveway and a garage full of boxes.',
    'Every house has a basketball hoop. Where’s the league?',
    'We’re ten minutes out of town and I miss the bagels.',
  ],
  merge: [
    'That gap was bigger before I put my blinker on.',
    'Come on, let me in. I brought my own petrol.',
    'A courtesy wave costs nothing, mate.',
    'Thank you for letting me in. I take it all back.',
  ],
  highway: [
    'We’ve passed each other three times. Are we friends now?',
    'Mate, pick a lane. Any one of these lovely lanes.',
    'You’re so close I can read your tyre pressure.',
    'All that horsepower, just to get here at the same time.',
    'That was my following distance. Glad you liked it.',
    'I’m saving fuel. Apparently that’s controversial.',
    'If you’re going to ride my bumper, at least chip in for tolls.',
  ],
  rain: [
    'Wipers on. Suddenly everybody’s a submarine captain.',
    'I washed Pearl yesterday. Of course it’s raining.',
  ],
  other: [
    ['Hey, easy on the brakes! My coffee’s got no lid!', 'That sounds like a lid problem.'],
    ['You gonna use that gap or rent it out?', 'I’m waiting for a better offer.'],
    ['Nice blinker! You selling it?', 'Only used it twice.'],
    ['Hey, Pearl! The gas pedal’s on the right!', 'Thank you, Professor.'],
    ['Come on, I’ve got groceries melting back here!'],
    ['Hey! Save some road for the rest of us!'],
    ['Buddy, I’m getting older back here!'],
    ['Move it! The light’s green in my heart!'],
  ],
  stopped: [
    ['Come on! I’ve seen this light change seasons!', 'We’ve been here nine seconds.'],
    ['Hey, I was young when we got here!'],
    ['Great. The guy walking his dog just passed me again.'],
    ['Buddy, we moving today?', 'Soon as the entire cast of Broadway gets across.'],
    ['That pigeon’s made it three blocks. We’ve made it six feet.'],
    ['I should’ve taken the train!', 'You’d miss my company.'],
  ],
  cab: [
    ['Hey! I get paid by the mile, not the scenery!'],
    ['You sightseeing? I can give you a receipt!'],
    ['Buddy, my meter’s running!', 'So’s my patience.'],
    ['Who taught you to drive, the subway?', 'It was a very short course.'],
  ],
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
  const [text, reply] = other
    ? draw(stopped ? 'stopped' : cab ? 'cab' : 'other')
    : [chat.reply ?? draw(topic(d))]
  const seconds = Math.max(3.1, text.split(' ').length / 2.85 + 0.8)
  const line = {
    speaker: other ? (cab ? 'Cab driver' : 'Other driver') : 'Driver',
    text,
    pan: other ? Math.sign(d.offset - other.z) * 0.54 : 0,
    honk: !!other && (stopped || Math.random() < 0.4),
    start: d.elapsed,
    until: d.elapsed + seconds * 1.38,
  }
  chat.neighbor = !other && !chat.reply
  chat.reply = reply && Math.random() < 0.6 ? reply : null
  chat.next = chat.reply ? line.until + 0.46 : d.elapsed + 23 + Math.random() * 9
  d.remark = line
  sound?.remark(line)
}
