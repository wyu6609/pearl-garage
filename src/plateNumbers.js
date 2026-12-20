// Compact serials for the garage. The artwork supplies any separator.
// These model the format, independent of actual DMV reservations or availability.
const letters = 'ABCDEFGHJKLMNPRSTUVWXYZ'
const jerseySeries = letters.replace(/[TX]/g, '')

export const plateStates = {
  // NJ's reversed series puts the trailer/commercial exclusion in the suffix.
  // https://allaboutlicenseplates.com/displayPage.asp?code=nj&country=US&jurisdiction=New+Jersey&p=Passenger
  // https://www.nj.gov/mvc/pdf/about/advisories/advisory-2010-005.pdf
  NJ: {
    name: 'New Jersey',
    example: 'A12BCD',
    pattern: /^[A-HJ-NPR-Z][1-9]\d[A-HJ-NPRSU-WYZ][A-HJ-NPR-Z]{2}$/,
  },
  // https://allaboutlicenseplates.com/displayPage.asp?code=ny&country=US&jurisdiction=New+York&p=Passenger
  NY: {
    name: 'New York',
    example: 'KLR1234',
    pattern: /^[A-HJ-NPR-Z]{3}[1-9]\d{3}$/,
  },
  // Use ordinary five- and six-digit numbers, leaving out the low-digit tags.
  // https://www.thedelaware3000.org/all-types/pass-non-pass/passenger.html
  DE: {
    name: 'Delaware',
    example: '123456',
    pattern: /^[1-9]\d{4,5}$/,
  },
  // California reversed its auto series in 2026. Only the middle letter may be I, O or Q.
  // https://www.dmv.ca.gov/portal/file/25vin12-pdf/
  CA: {
    name: 'California',
    example: '123ABC4',
    pattern: /^(?!000)\d{3}[A-HJ-NPR-Z][A-Z][A-HJ-NPR-Z][1-9]$/,
  },
}

export function randomPlate(state, random = Math.random) {
  const integer = (min, max) => min + Math.floor(random() * (max - min + 1))
  const pick = (alphabet = letters) => alphabet[integer(0, alphabet.length - 1)]
  switch (state) {
    case 'NJ':
      return pick() + integer(10, 99) + pick(jerseySeries) + pick() + pick()
    case 'NY':
      // Draw from the Excelsior series, including retained formats in the pattern above.
      return pick('KL') + pick() + pick() + integer(1000, 9999)
    case 'DE':
      return String(integer(10000, 999999))
    case 'CA': {
      const digits = String(integer(1, 999)).padStart(3, '0')
      return digits + pick() + pick('ABCDEFGHIJKLMNOPQRSTUVWXYZ') + pick() + integer(1, 9)
    }
    default:
      throw new RangeError('Unknown plate state')
  }
}
