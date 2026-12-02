import * as YAML from 'yaml'
import { _map, _seq, source } from '../_utils.ts'

describe('tabs as indentation', () => {
  test('fail on map value indented with tab', () => {
    const src = 'a:\n\t1\nb:\n\t2\n'
    const doc = YAML.parseDocument(src)
    expect(doc.errors[0]).toMatchObject({ code: 'TAB_AS_INDENT' })
  })

  test('block sequence with leading tab', () => {
    const doc = YAML.parseDocument('\t- x')
    expect(doc.errors).toMatchObject([{ code: 'TAB_AS_INDENT' }])
  })

  test('block map with leading tab', () => {
    const doc = YAML.parseDocument('\tx: y')
    expect(doc.errors).toMatchObject([{ code: 'TAB_AS_INDENT' }])
  })
})

test('end with missing block map : indicator (#6)', () => {
  const src = 'abc: 123\ndef'
  const doc = YAML.parseDocument(src)
  expect(doc.errors).toMatchObject([{ pos: [9, 12] }])
})

describe('multiple trailing commas (#7)', () => {
  test('map', () => {
    const src = '{ , }\n---\n{ 123,,, }\n'
    const docs = YAML.parseAllDocuments(src)
    expect(docs[0].errors).toMatchObject([{ pos: [2, 3] }])
    expect(docs[1].errors).toMatchObject([{ pos: [16, 17] }, { pos: [17, 18] }])
  })

  test('seq', () => {
    const src = '[ , ]\n---\n[ 123,,, ]\n'
    const docs = YAML.parseAllDocuments(src)
    expect(docs[0].errors).toMatchObject([{ pos: [2, 3] }])
    expect(docs[1].errors).toMatchObject([{ pos: [16, 17] }, { pos: [17, 18] }])
  })
})

describe('block scalars', () => {
  test('invalid header', () => {
    const doc = YAML.parseDocument('>99\n foo\n')
    expect(doc.errors).toMatchObject(
      [
        'Block scalar header includes extra characters: >99',
        'Unexpected scalar at node end'
      ].map(msg => ({ message: expect.stringContaining(msg) }))
    )
  })
  test('missing newline at header end', () => {
    const doc = YAML.parseDocument('> foo\n')
    expect(doc.errors).toHaveLength(1)
    expect(doc.errors[0].message).toMatch('Not a YAML token: foo')
  })
})

describe('flow scalars', () => {
  test('invalid hex escapes', () => {
    const doc = YAML.parseDocument('"\\x0"')
    expect(doc.errors).toMatchObject([{ code: 'BAD_DQ_ESCAPE' }])
  })

  test('invalid unicode escapes', () => {
    const doc = YAML.parseDocument('"\\U00110000"')
    expect(doc.errors).toMatchObject([{ code: 'BAD_DQ_ESCAPE' }])
  })
})

describe('block collections', () => {
  test('mapping with bad indentation', () => {
    const src = 'foo: "1"\n bar: 2\n'
    const doc = YAML.parseDocument(src)
    expect(doc.errors).toHaveLength(1)
    expect(doc.errors[0].message).toMatch(
      'All mapping items must start at the same column'
    )
    expect(doc.value).toMatchObject(_map({ foo: '1', bar: 2 }))
  })

  test('sequence with bad indentation', () => {
    const src = '- "foo"\n - bar\n'
    const doc = YAML.parseDocument(src)
    expect(doc.errors).toHaveLength(1)
    expect(doc.errors[0].message).toMatch(
      'All sequence items must start at the same column'
    )
    expect(doc.value).toMatchObject(_seq('foo', _seq('bar')))
  })

  test('seq item in mapping', () => {
    const src = 'foo: "1"\n- bar\n'
    const doc = YAML.parseDocument(src)
    expect(doc.errors).toMatchObject([
      { code: 'MULTILINE_IMPLICIT_KEY' },
      { code: 'UNEXPECTED_TOKEN' },
      { code: 'MISSING_CHAR' }
    ])
    expect(doc.value).toMatchObject(
      _map([
        ['foo', '1'],
        [null, { key: { value: null }, value: null }]
      ])
    )
  })

  test('doubled value indicator', () => {
    const doc = YAML.parseDocument('foo : : bar\n')
    expect(doc.errors).toMatchObject([
      {
        message: source`
          Nested mappings are not allowed in compact mappings at line 1, column 7:

          foo : : bar
                ^
        `
      }
    ])
  })

  test('excessively long key', () => {
    const doc = YAML.parseDocument(`foo ${'x'.repeat(1024)} : bar\n`)
    expect(doc.errors).toMatchObject([
      {
        message: source`
          The : indicator must be at most 1024 chars after the start of an implicit block mapping key at line 1, column 1:

          foo xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx…
          ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
        `
      }
    ])
  })

  test('key after long comment on empty value (#413)', () => {
    const doc = YAML.parseDocument(source`
      one:
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
      two: b
    `)
    expect(doc.errors).toMatchObject([])
  })

  test('key after long comment on block map (#413)', () => {
    const doc = YAML.parseDocument(source`
      one:
        sub: a
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
      two: b
    `)
    expect(doc.errors).toMatchObject([])
  })

  test('key after long comment on block seq (#413)', () => {
    const doc = YAML.parseDocument(source`
      one:
        - a
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
        # large block of text, large block of text, large block of text, large block of text, large block of text,
      two: b
    `)
    expect(doc.errors).toMatchObject([])
  })

  test('sequence with compact mapping value on same line with mapping key (#603)', () => {
    const doc = YAML.parseDocument('abc: - foo: bar')
    expect(doc.errors).toMatchObject([{ code: 'UNEXPECTED_TOKEN' }])
  })
})

describe('flow collections', () => {
  test('start only of flow map (#8)', () => {
    const doc = YAML.parseDocument('{')
    expect(doc.errors).toMatchObject([{ code: 'MISSING_CHAR', pos: [1, 2] }])
  })

  test('start only of flow sequence (#8)', () => {
    const doc = YAML.parseDocument('[')
    expect(doc.errors).toMatchObject([{ code: 'MISSING_CHAR', pos: [1, 2] }])
  })

  test('flow sequence without end', () => {
    const doc = YAML.parseDocument('[ foo, bar,')
    expect(doc.errors).toMatchObject([{ code: 'MISSING_CHAR', pos: [11, 12] }])
  })

  test('doc-end within flow sequence', () => {
    const doc = YAML.parseDocument('[ foo, bar,\n...\n]', {
      prettyErrors: false
    })
    expect(doc.errors).toMatchObject([
      { code: 'MISSING_CHAR' },
      { message: 'Unexpected flow-seq-end token in YAML document: "]"' },
      {
        message:
          'Source contains multiple documents; please use YAML.parseAllDocuments()'
      }
    ])
  })

  test('block scalar in flow collection', () => {
    const doc = YAML.parseDocument('{ |\n foo\n}')
    expect(doc.errors).toHaveLength(1)
    expect(doc.errors[0].message).toMatch(
      'Plain value cannot start with block scalar indicator |'
    )
  })

  test('block seq in flow collection', () => {
    const doc = YAML.parseDocument('{\n- foo\n}')
    expect(doc.errors).toMatchObject([{ code: 'BLOCK_IN_FLOW' }])
  })

  test('anchor before explicit key indicator in block map', () => {
    const doc = YAML.parseDocument('&a ? A')
    expect(doc.errors).toMatchObject([{ code: 'BAD_PROP_ORDER' }])
  })

  test('anchor before explicit key indicator in flow map', () => {
    const doc = YAML.parseDocument('{ &a ? A }')
    expect(doc.errors).toMatchObject([{ code: 'BAD_PROP_ORDER' }])
  })

  test('flow map with doubled indicator', () => {
    const doc = YAML.parseDocument('{ foo: : bar }')
    expect(doc.errors).toMatchObject([{ code: 'UNEXPECTED_TOKEN' }])
  })
})

describe('comments', () => {
  test('comment without whitespace after tag', () => {
    const doc = YAML.parseDocument('!<a>#cc\nA')
    expect(doc.errors).toHaveLength(2)
    expect(doc.errors[0].message).toMatch(
      'Tags and anchors must be separated from the next token by white space'
    )
    expect(doc.errors[1].message).toMatch(
      'Comments must be separated from other tokens by white space characters'
    )
  })

  test('comment without whitespace after value', () => {
    const doc = YAML.parseDocument('foo: "bar"#cc')
    expect(doc.errors).toHaveLength(1)
    expect(doc.errors[0].message).toMatch(
      'Comments must be separated from other tokens by white space characters'
    )
  })
})

describe('pretty errors', () => {
  test('end with missing block map : indicator (#6)', () => {
    const src = 'abc: 123\ndef'
    const doc = YAML.parseDocument(src, { prettyErrors: true })
    expect(doc.errors).toMatchObject([
      {
        message: source`
          Implicit map keys need to be followed by map values at line 2, column 1:

          abc: 123
          def
          ^^^
        `,
        pos: [9, 12],
        linePos: [
          { line: 2, col: 1 },
          { line: 2, col: 4 }
        ]
      }
    ])
    expect(doc.errors[0]).not.toHaveProperty('source')
  })

  test('multiple trailing commas in mappings (#7)', () => {
    const src = '{ , }\n---\n{ 123,,, }\n'
    const docs = YAML.parseAllDocuments(src, { prettyErrors: true })
    expect(docs[0].errors).toMatchObject([
      {
        message: source`
          Unexpected , in flow map at line 1, column 3:

          { , }
            ^
        `,
        pos: [2, 3],
        linePos: [
          { line: 1, col: 3 },
          { line: 1, col: 4 }
        ]
      }
    ])
    expect(docs[0].errors[0]).not.toHaveProperty('source')
    expect(docs[1].errors).toMatchObject([
      {
        code: 'UNEXPECTED_TOKEN',
        message: source`
          Unexpected , in flow map at line 3, column 7:

          { 123,,, }
                ^
        `,
        pos: [16, 17],
        linePos: [
          { line: 3, col: 7 },
          { line: 3, col: 8 }
        ]
      },
      {
        code: 'UNEXPECTED_TOKEN',
        message: source`
          Unexpected , in flow map at line 3, column 8:

          { 123,,, }
                 ^
        `,
        pos: [17, 18],
        linePos: [
          { line: 3, col: 8 },
          { line: 3, col: 9 }
        ]
      }
    ])
    expect(docs[1].errors[0]).not.toHaveProperty('source')
    expect(docs[1].errors[1]).not.toHaveProperty('source')
  })

  test('pretty warnings', () => {
    const src = '%FOO\n---bar\n'
    const doc = YAML.parseDocument(src, { prettyErrors: true })
    expect(doc.warnings).toMatchObject([{ name: 'YAMLWarning' }])
  })

  test('repeated CR', () => {
    const src = '[' + '\r'.repeat(80)
    const doc = YAML.parseDocument(src, { prettyErrors: true })
    expect(doc.errors[0]).not.toHaveProperty('source')
  })
})

describe('tags on invalid nodes', () => {
  test('!!map on scalar', () => {
    const doc = YAML.parseDocument('!!map foo')
    expect(doc.warnings).toHaveLength(1)
    expect(doc.warnings[0].message).toMatch(
      'Unresolved tag: tag:yaml.org,2002:map'
    )
    expect(doc.toJS()).toBe('foo')
  })

  test('!!str on map', () => {
    const doc = YAML.parseDocument('!!str { answer: 42 }')
    expect(doc.warnings).toHaveLength(1)
    expect(doc.warnings[0].message).toMatch(
      'Unresolved tag: tag:yaml.org,2002:str'
    )
    expect(doc.toJS()).toMatchObject({ answer: 42 })
  })
})

describe('properties on block sequences without newline after props', () => {
  test('valid properties with newline', () => {
    const doc = YAML.parseDocument('! &a\n- b')
    expect(doc.errors).toMatchObject([])
  })

  test('properties on sequence without newline', () => {
    const doc = YAML.parseDocument('!\n&a - b')
    expect(doc.errors).toMatchObject([
      { code: 'MISSING_CHAR' },
      { code: 'UNEXPECTED_TOKEN' }
    ])
  })

  test('properties on empty sequence without newline', () => {
    const doc = YAML.parseDocument('&a\n! -')
    expect(doc.errors).toMatchObject([{ code: 'MISSING_CHAR' }])
  })

  test('properties on sequence with newline after item indicator', () => {
    const doc = YAML.parseDocument('!\n&a -\n b')
    expect(doc.errors).toMatchObject([{ code: 'MISSING_CHAR' }])
  })
})

describe('invalid options', () => {
  test('unknown schema', () => {
    expect(() => new YAML.Document(undefined, { schema: 'foo' })).toThrow(
      /Unknown schema/
    )
  })

  test('unknown custom tag', () => {
    // @ts-expect-error Deprecated option
    expect(() => new YAML.Document(undefined, { customTags: ['foo'] })).toThrow(
      /Unknown custom tag/
    )
  })
})

test('broken document with comment before first node', () => {
  const doc = YAML.parseDocument('#c\n*x\nfoo\n', { prettyErrors: false })
  expect(doc.errors).toMatchObject([
    { message: 'Unexpected scalar at node end' }
  ])
})

test('multiple tags on one node', () => {
  const doc = YAML.parseDocument('!foo !bar baz\n')
  expect(doc.value).toMatchObject({ value: 'baz', type: 'PLAIN' })
  expect(doc.errors).toHaveLength(1)
  expect(doc.warnings).toHaveLength(1)
})

if (typeof global !== 'undefined') {
  describe('logLevel', () => {
    const mock = vi
      .spyOn(global.process, 'emitWarning')
      .mockImplementation(() => {})
    afterEach(() => mock.mockRestore())

    test('by default, warn for tag fallback', () => {
      YAML.parse('!foo bar')
      const message = source`
      Unresolved tag: !foo at line 1, column 1:

      !foo bar
      ^^^^
    `
      expect(mock.mock.calls).toMatchObject([[{ message }]])
    })

    test("silence warnings with logLevel: 'error'", () => {
      YAML.parse('!foo bar', { logLevel: 'error' })
      expect(mock).toHaveBeenCalledTimes(0)
    })

    test("silence warnings with logLevel: 'silent'", () => {
      YAML.parse('!foo bar', { logLevel: 'silent' })
      expect(mock).toHaveBeenCalledTimes(0)
    })

    test("silence errors with logLevel: 'silent'", () => {
      const res = YAML.parse('foo: bar: baz\n---\ndoc2\n', {
        logLevel: 'silent'
      })
      expect(res).toMatchObject({ foo: { bar: 'baz' } })
    })
  })

  describe('NUMBER_OVERFLOW', () => {
    let mock: ReturnType<typeof vi.spyOn>
    beforeEach(() => {
      mock = vi
        .spyOn(global.process, 'emitWarning')
        .mockImplementation(() => {})
    })
    afterEach(() => mock.mockRestore())

    const expectWarning = (src: string, options?: YAML.ParseOptions) => {
      const doc = YAML.parseDocument(src, options)
      expect(doc.errors).toHaveLength(0)
      expect(doc.warnings).toHaveLength(1)
      expect(doc.warnings[0]).toMatchObject({ code: 'NUMBER_OVERFLOW' })
    }

    describe('float overflow', () => {
      for (const src of ['61e9540', '-1e400', '1e309']) {
        test(`${src} parses with a NUMBER_OVERFLOW warning`, () => {
          expectWarning(src)
        })

        test(`${src} emits a process warning`, () => {
          YAML.parse(src)
          expect(mock).toHaveBeenCalledTimes(1)
          expect(mock.mock.calls[0][0]).toMatchObject({
            code: 'NUMBER_OVERFLOW'
          })
        })

        test(`${src} is silent with logLevel: 'silent'`, () => {
          YAML.parse(src, { logLevel: 'silent' })
          expect(mock).toHaveBeenCalledTimes(0)
        })

        test(`${src} is silent with logLevel: 'error'`, () => {
          YAML.parse(src, { logLevel: 'error' })
          expect(mock).toHaveBeenCalledTimes(0)
        })
      }
    })

    describe('float underflow', () => {
      for (const src of ['1e-400', '-5e-325'])
        test(`${src} parses with a NUMBER_OVERFLOW warning`, () => {
          expectWarning(src)
        })
    })

    describe('non-overflow floats', () => {
      for (const src of [
        '0.0',
        '-0.0',
        '0e-400',
        '0.0e400',
        '.inf',
        '+.inf',
        '-.inf',
        '.nan',
        '1.5e10',
        '1e-300'
      ])
        test(`${src} parses without warnings`, () => {
          const doc = YAML.parseDocument(src)
          expect(doc.warnings).toHaveLength(0)
        })
    })

    describe('integer overflow', () => {
      for (const src of [
        '9007199254740993',
        '-9007199254740993',
        '0x1fffffffffffff0'
      ])
        test(`${src} parses with a NUMBER_OVERFLOW warning`, () => {
          expectWarning(src)
        })
    })

    describe('safe integers and bigint', () => {
      for (const src of ['9007199254740991', '-9007199254740991'])
        test(`${src} parses without warnings`, () => {
          const doc = YAML.parseDocument(src)
          expect(doc.warnings).toHaveLength(0)
        })

      test('intAsBigInt: true avoids the warning', () => {
        const doc = YAML.parseDocument('9007199254740993', {
          intAsBigInt: true
        })
        expect(doc.warnings).toHaveLength(0)
        expect(doc.value).toMatchObject({ value: 9007199254740993n })
      })
    })

    test('failsafe schema keeps overflow float as string', () => {
      const doc = YAML.parseDocument('gitsha: 61e9540', { schema: 'failsafe' })
      expect(doc.warnings).toHaveLength(0)
      expect(doc.value).toMatchObject(_map({ gitsha: '61e9540' }))
    })

    describe('schema variants', () => {
      test('YAML 1.1 warns for float overflow', () => {
        const doc = YAML.parseDocument('1e309', { version: '1.1' })
        expect(doc.errors).toHaveLength(0)
        expect(doc.warnings).toHaveLength(1)
        expect(doc.warnings[0]).toMatchObject({ code: 'NUMBER_OVERFLOW' })
      })

      test('JSON warns for float overflow', () => {
        const doc = YAML.parseDocument('1e999', { schema: 'json' })
        expect(doc.errors).toHaveLength(0)
        expect(doc.warnings).toHaveLength(1)
        expect(doc.warnings[0]).toMatchObject({ code: 'NUMBER_OVERFLOW' })
      })
    })
  })

  describe('Invalid plain first characters', () => {
    for (const ch of [',', '%', '@', '`'])
      test(ch, () => {
        const doc = YAML.parseDocument(`- ${ch}foo`)
        expect(doc.errors).toMatchObject([{ code: 'BAD_SCALAR_START' }])
      })
  })
}
