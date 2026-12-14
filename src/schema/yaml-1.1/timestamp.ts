import type { Scalar } from '../../nodes/Scalar.ts'
import { stringifyNumber } from '../../stringify/stringifyNumber.ts'
import type { ScalarTag } from '../types.ts'

/** Internal types handle bigint as number, because TS can't figure it out. */
function parseSexagesimal<B extends boolean>(str: string, asBigInt?: B) {
  const sign = str[0]
  const parts = sign === '-' || sign === '+' ? str.substring(1) : str
  const num = (n: number | string) =>
    asBigInt ? (BigInt(n) as unknown as number) : Number(n)
  const res = parts
    .replace(/_/g, '')
    .split(':')
    .reduce((res, p) => res * num(60) + num(p), num(0))
  return (sign === '-' ? num(-1) * res : res) as B extends true
    ? number | bigint
    : number
}

/**
 * hhhh:mm:ss.sss
 *
 * Internal types handle bigint as number, because TS can't figure it out.
 */
function stringifySexagesimal(node: Scalar) {
  let { value } = node as Scalar<number>
  let num = (n: number) => n
  if (typeof value === 'bigint') num = n => BigInt(n) as unknown as number
  else if (isNaN(value) || !isFinite(value)) return stringifyNumber(node)
  let sign = ''
  if (value < 0) {
    sign = '-'
    value *= num(-1)
  }
  const _60 = num(60)
  const parts = [value % _60] // seconds, including ms
  if (value < 60) {
    parts.unshift(0) // at least one : is required
  } else {
    value = (value - parts[0]) / _60
    parts.unshift(value % _60) // minutes
    if (value >= 60) {
      value = (value - parts[0]) / _60
      parts.unshift(value) // hours
    }
  }
  return (
    sign +
    parts
      .map(n => String(n).padStart(2, '0'))
      .join(':')
      .replace(/000000\d*$/, '') // % 60 may introduce error
  )
}

export const intTime: ScalarTag & { test: (value: string) => boolean } = {
  identify: value => typeof value === 'bigint' || Number.isInteger(value),
  default: true,
  tag: 'tag:yaml.org,2002:int',
  format: 'TIME',
  test: str => /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+$/.test(str),
  resolve: (str, _onError, { intAsBigInt }) =>
    parseSexagesimal(str, intAsBigInt),
  stringify: stringifySexagesimal
}

export const floatTime: ScalarTag & { test: (value: string) => boolean } = {
  identify: value => typeof value === 'number',
  default: true,
  tag: 'tag:yaml.org,2002:float',
  format: 'TIME',
  test: str => /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+\.[0-9_]*$/.test(str),
  resolve: str => parseSexagesimal(str, false),
  stringify: stringifySexagesimal
}

const timestampRe = RegExp(
  '^([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})' + // YYYY-Mm-Dd
    '(?:' + // time is optional
    '(?:t|T|[ \\t]+)' + // t | T | whitespace
    '([0-9]{1,2}):([0-9]{1,2}):([0-9]{1,2}(\\.[0-9]+)?)' + // Hh:Mm:Ss(.ss)?
    '(?:[ \\t]*(Z|[-+][012]?[0-9](?::[0-9]{2})?))?' + // Z | +5 | -03:30
    ')?$'
)
export const timestamp: ScalarTag & { test: (value: string) => boolean } = {
  identify: value => value instanceof Date,
  default: true,
  tag: 'tag:yaml.org,2002:timestamp',

  // If the time zone is omitted, the timestamp is assumed to be specified in UTC. The time part
  // may be omitted altogether, resulting in a date format. In such a case, the time part is
  // assumed to be 00:00:00Z (start of day, UTC).
  test: str => timestampRe.test(str),

  resolve(str) {
    const match = str.match(timestampRe)
    if (!match)
      throw new Error('!!timestamp expects a date, starting with yyyy-mm-dd')
    const [, year, month, day, hour, minute, second] = match.map(Number)
    const millisec = match[7] ? Number((match[7] + '00').substr(1, 3)) : 0
    let date = Date.UTC(
      year,
      month - 1,
      day,
      hour || 0,
      minute || 0,
      second || 0,
      millisec
    )
    const tz = match[8]
    if (tz && tz !== 'Z') {
      let d = parseSexagesimal(tz, false)
      // A colon separates hours and minutes, so parseSexagesimal() already
      // returns minutes. Without one, the offset is expressed in hours.
      if (!tz.includes(':')) d *= 60
      date -= 60000 * d
    }
    return new Date(date)
  },

  stringify: ({ value }) =>
    (value as Date)?.toISOString().replace(/(T00:00:00)?\.000Z$/, '') ?? ''
}
