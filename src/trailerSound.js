// The latch and end stop share the roller voice, so either contact stops
// the rumble even after a reversal. The two safety chains ring independently.
export function trailerSound(effect, cue, duration) {
  const travel = (fallback) =>
    Number.isFinite(duration) ? Math.min(6, Math.max(0.05, duration)) : fallback
  if (cue === 'chains') {
    for (const side of [-1, 1]) {
      effect('chain' + side, side * 0.28, 0.49, (tone, band) => {
        const start = side < 0 ? 0 : 0.136
        // Stagger the two hooks, then let successive links bounce and settle.
        band(start, 0.094, 1340, 510, 1.45, 0.46)
        for (const [i, t] of [0, 0.043, 0.074, 0.122, 0.148, 0.205].entries()) {
          const hz = 1470 + Math.random() * 1090
          const weight = [1, 0.58, 0.38, 0.72, 0.43, 0.24][i]
          tone(start + t, 0.172, hz, hz * 0.995, 0.049 * weight)
          band(start + t, 0.056, hz * 1.89, hz, 2.1, 0.39 * weight)
        }
      })
    }
    return
  }

  if (cue === 'roll' || cue === 'stop' || cue === 'latch' || cue === 'unlatch') {
    const key = cue === 'unlatch' ? 'doorHandle' : 'doorRollers'
    effect(key, 0, 0.64, (tone, band) => {
      if (cue === 'roll') {
        const run = travel(1.48)
        // A broad hollow rumble inside the box. Hinges knock as each slat
        // enters the bend, bunching together at the fastest part of travel.
        band(0, run, [118, 228, 292, 310, 278, 193, 111], null, 1.04, 0.56, 0.19, 0.72)
        band(0, run, [740, 1250, 1360, 1280, 770], null, 2.1, 0.19, 0.22, 0.76)
        const slats = Math.max(1, Math.round(8 * Math.min(1, run / 1.48)))
        for (let i = 0; i < slats; i++) {
          const at = (Math.acos(1 - (2 * i + 1) / slats) / Math.PI) * run
          const hz = 238 + Math.random() * 39
          band(at, 0.092, 1580, 540, 1.3, 0.25 + Math.random() * 0.17)
          tone(at, 0.129, hz, hz * 0.8, 0.052)
        }
      } else if (cue === 'unlatch') {
        band(0, 0.052, 3100, 1450, 1.35, 0.39)
        tone(0, 0.109, 742, 661, 0.043)
        band(0.068, 0.082, 1060, 430, 1.5, 0.49)
        tone(0.068, 0.19, 207, 129, 0.088)
      } else {
        // The upward stops are rubber. Closing also seats a steel catch.
        const down = cue === 'latch'
        band(0, 0.166, 425, 176, 0.9, down ? 0.98 : 0.65)
        tone(0.003, 0.298, down ? 121 : 165, down ? 74 : 107, down ? 0.177 : 0.103)
        band(0.018, 0.138, 1460, 634, 1.45, 0.27)
        if (down) {
          band(0.109, 0.065, 2370, 861, 1.3, 0.52)
          tone(0.112, 0.174, 381, 323, 0.081)
          band(0.156, 0.033, 3330, 1980, 1.65, 0.27)
        }
      }
    })
    return
  }

  if (cue === 'plug' || cue === 'unplug') {
    // Rubber jacket rubbing against the socket before the detent clicks.
    effect('trailerPlug', -0.12, 0.6, (tone, band) => {
      const insert = cue === 'plug'
      const hit = insert ? 0.093 : 0
      band(insert ? 0 : 0.024, 0.118, 795, 1170, 1.7, 0.21, 0.28, 0.7)
      band(hit, 0.049, 2760, 1190, 1.4, 0.37)
      tone(hit + 0.003, 0.075, 483, 248, 0.085)
    })
    return
  }

  effect('drawbar', 0, 0.62, (tone, band) => {
    if (cue === 'slide') {
      const run = travel(0.55)
      band(0, run, [330, 740, 512, 957, 640, 373], null, 2.4, 0.37, 0.12, 0.82)
      band(0, run, 1270, 2800, 1.86, 0.127, 0.12, 0.72)
      band(run * 0.9, 0.096, 925, 320, 1.35, 0.49)
      tone(run * 0.9, 0.182, 288, 228, 0.073)
    } else if (cue === 'pin') {
      // The pin passes through two walls of the receiver tube.
      for (const t of [0, 0.084]) {
        band(t, 0.061, 2200, 800, 1.45, 0.47)
        tone(t, 0.17, 655, 608, 0.059)
        tone(t, 0.107, 1698, 1683, 0.022)
      }
    } else if (cue === 'clip') {
      band(0, 0.053, 3520, 1810, 1.54, 0.34)
      tone(0, 0.139, 1530, 1350, 0.046)
      tone(0.009, 0.124, 2964, 2895, 0.016)
    } else if (cue === 'wheels') {
      const run = travel(2)
      band(0, run, 177, 212, 1.15, 0.4, 0.18, 0.71)
      band(0, run, 628, 477, 1.28, 0.095, 0.15, 0.74)
      band(run * 0.71, run * 0.28, 950, 683, 7, 0.108, 0.27, 0.61)
    } else if (cue === 'couple' || cue === 'release') {
      // Weight settles onto the ball, with a second strike as the lever
      // cams shut. On release the lever moves first and the tongue lifts.
      const seat = cue === 'couple'
      const lever = seat ? 0.141 : 0
      const ball = seat ? 0 : 0.104
      band(lever, 0.086, 2190, 833, 1.33, 0.53)
      tone(lever, 0.173, 530, 441, 0.067)
      band(ball, 0.127, 626, 223, 1.12, seat ? 0.86 : 0.47)
      tone(ball + 0.003, 0.23, 156, 103, seat ? 0.168 : 0.072)
      tone(ball, 0.185, 388, 354, 0.046)
    }
  })
}
