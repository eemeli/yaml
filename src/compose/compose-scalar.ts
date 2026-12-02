import { Scalar } from '../nodes/Scalar.ts'
import type { BlockScalar, FlowScalar, SourceToken } from '../parse/cst.ts'
import type { Schema } from '../schema/Schema.ts'
import type { ScalarTag } from '../schema/types.ts'
import type { ComposeContext } from './compose-node.ts'
import type { ComposeErrorHandler } from './composer.ts'
import { resolveBlockScalar } from './resolve-block-scalar.ts'
import { resolveFlowScalar } from './resolve-flow-scalar.ts'

export function composeScalar(
  ctx: ComposeContext,
  token: FlowScalar | BlockScalar,
  tagToken: SourceToken | null,
  onError: ComposeErrorHandler
): Scalar {
  const { value, type, comment, range } =
    token.type === 'block-scalar'
      ? resolveBlockScalar(ctx, token, onError)
      : resolveFlowScalar(token, ctx.options.strict, onError)

  const tagName = tagToken
    ? ctx.directives.tagName(tagToken.source, msg =>
        onError(tagToken, 'TAG_RESOLVE_FAILED', msg)
      )
    : null

  let tag: ScalarTag
  if (ctx.options.stringKeys && ctx.atKey) {
    tag = ctx.schema.scalar
  } else if (tagName)
    tag = findScalarTagByName(ctx.schema, value, tagName, tagToken!, onError)
  else if (token.type === 'scalar')
    tag = findScalarTagByTest(ctx, value, token, onError)
  else tag = ctx.schema.scalar

  let scalar: Scalar
  try {
    const res = tag.resolve(
      value,
      msg => onError(tagToken ?? token, 'TAG_RESOLVE_FAILED', msg),
      ctx.options
    )
    scalar = res instanceof Scalar ? res : new Scalar(res)
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    onError(tagToken ?? token, 'TAG_RESOLVE_FAILED', msg)
    scalar = new Scalar(value)
  }
  if (typeof scalar.value === 'number') {
    if (
      tag.tag === 'tag:yaml.org,2002:int' &&
      !Number.isSafeInteger(scalar.value)
    )
      onError(
        tagToken ?? token,
        'NUMBER_OVERFLOW',
        `Integer value ${value} cannot be exactly represented as a JS Number; consider using intAsBigInt: true`,
        true
      )
    else if (tag.tag === 'tag:yaml.org,2002:float') {
      if (!/^[+-]?\.(?:inf|nan)$/i.test(value)) {
        if (!Number.isFinite(scalar.value))
          onError(
            tagToken ?? token,
            'NUMBER_OVERFLOW',
            `Floating-point value ${value} overflows JS Number to ${scalar.value}`,
            true
          )
        else if (scalar.value === 0) {
          const mantissa = value.split(/[eE]/)[0]
          if (/[1-9]/.test(mantissa))
            onError(
              tagToken ?? token,
              'NUMBER_OVERFLOW',
              `Floating-point value ${value} underflows JS Number to ${Object.is(scalar.value, -0) ? '-0' : '0'}`,
              true
            )
        }
      }
    }
  }
  scalar.range = range
  scalar.source = value
  if (type) scalar.type = type
  if (tagName) scalar.tag = tagName
  if (tag.format) scalar.format = tag.format
  if (comment) scalar.comment = comment

  return scalar
}

function findScalarTagByName(
  schema: Schema,
  value: string,
  tagName: string,
  tagToken: SourceToken,
  onError: ComposeErrorHandler
) {
  if (tagName === '!') return schema.scalar // non-specific tag
  const matchWithTest: ScalarTag[] = []
  for (const tag of schema.tags) {
    if (!tag.collection && tag.tag === tagName) {
      if (tag.default && tag.test) matchWithTest.push(tag)
      else return tag
    }
  }
  for (const tag of matchWithTest) if (tag.test?.(value)) return tag
  const kt = schema.knownTags[tagName]
  if (kt && !kt.collection) {
    // Ensure that the known tag is available for stringifying,
    // but does not get used by default.
    schema.tags.push(Object.assign({}, kt, { default: false, test: undefined }))
    return kt
  }
  onError(
    tagToken,
    'TAG_RESOLVE_FAILED',
    `Unresolved tag: ${tagName}`,
    tagName !== 'tag:yaml.org,2002:str'
  )
  return schema.scalar
}

const schemaTagsWithTest = new WeakMap<Schema, ScalarTag[]>()

function findScalarTagByTest(
  { atKey, directives, schema }: ComposeContext,
  value: string,
  token: FlowScalar,
  onError: ComposeErrorHandler
) {
  let schemaTags = schemaTagsWithTest.get(schema)
  if (!schemaTags) {
    schemaTags = schema.tags.filter(
      (t): t is ScalarTag =>
        t.test !== undefined && (t.default === true || t.default === 'key')
    )
    schemaTagsWithTest.set(schema, schemaTags)
  }
  const tag =
    schemaTags.find(
      t =>
        (t.default === true || (atKey && t.default === 'key')) &&
        t.test?.(value)
    ) ?? schema.scalar

  if (schema.compat) {
    const compat =
      schema.compat.find(tag => tag.default && tag.test?.(value)) ??
      schema.scalar
    if (tag.tag !== compat.tag) {
      const ts = directives.tagString(tag.tag)
      const cs = directives.tagString(compat.tag)
      const msg = `Value may be parsed as either ${ts} or ${cs}`
      onError(token, 'TAG_RESOLVE_FAILED', msg, true)
    }
  }

  return tag
}
