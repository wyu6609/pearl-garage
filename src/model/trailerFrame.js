// The garage and both ends of the Drive animation share the same saved view.
export function trailerFrame(a, e, aspect) {
  // At three-quarter angles the near corners project beyond the side profile.
  const width = 4.4 + 5.6 * Math.abs(Math.sin(a)) + 1.03 * Math.abs(Math.sin(2 * a))
  return {
    x: 2.04 - 0.35 * Math.cos(a),
    y: 1.05,
    span: Math.max(width / aspect, 3.4 + 8 * Math.abs(Math.sin(e))),
  }
}
