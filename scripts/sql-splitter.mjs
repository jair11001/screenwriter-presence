export function splitSqlStatements(source) {
  const statements = []
  let statement = ''
  let quote = null
  let escapeString = false
  let dollarTag = null
  let lineComment = false
  let blockDepth = 0

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i]
    const next = source[i + 1]

    if (lineComment) {
      statement += char
      if (char === '\n') lineComment = false
      continue
    }
    if (blockDepth > 0) {
      if (char === '/' && next === '*') {
        statement += '/*'
        blockDepth += 1
        i += 1
      } else if (char === '*' && next === '/') {
        statement += '*/'
        blockDepth -= 1
        i += 1
      } else {
        statement += char
      }
      continue
    }
    if (dollarTag) {
      if (source.startsWith(dollarTag, i)) {
        statement += dollarTag
        i += dollarTag.length - 1
        dollarTag = null
      } else {
        statement += char
      }
      continue
    }
    if (quote) {
      statement += char
      if (quote === "'" && escapeString && char === '\\' && i + 1 < source.length) {
        statement += source[i + 1]
        i += 1
      } else if (char === quote) {
        if (next === quote) {
          statement += next
          i += 1
        } else {
          quote = null
          escapeString = false
        }
      }
      continue
    }

    if (char === '-' && next === '-') {
      statement += '--'
      lineComment = true
      i += 1
    } else if (char === '/' && next === '*') {
      statement += '/*'
      blockDepth = 1
      i += 1
    } else if (char === "'" || char === '"') {
      quote = char
      escapeString = char === "'" && /[eE]/.test(source[i - 1] ?? '') && (i < 2 || !/[A-Za-z0-9_$]/.test(source[i - 2]))
      statement += char
    } else if (char === '$') {
      const match = source.slice(i).match(/^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/)
      if (match) {
        dollarTag = match[0]
        statement += dollarTag
        i += dollarTag.length - 1
      } else {
        statement += char
      }
    } else if (char === ';') {
      if (statement.trim()) statements.push(statement.trim())
      statement = ''
    } else {
      statement += char
    }
  }

  if (quote || dollarTag || blockDepth > 0) {
    throw new Error('Unterminated quoted string, dollar-quoted block, or block comment in SQL migration.')
  }
  if (statement.trim()) statements.push(statement.trim())
  return statements
}
