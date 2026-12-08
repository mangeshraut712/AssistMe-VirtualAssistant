// Validate with the built-in parser, but do not serialize its result: numbers,
// duplicate keys, and escaped strings must keep their original spelling.
export function formatJson(source, pretty = true) {
    JSON.parse(source);
    const tokens = source.match(/"(?:[^"\\]|\\.)*"|[{}[\],:]|[^"{}[\],: \t\r\n]+/g);
    if (!pretty) return tokens.join('');

    const output = [];
    let depth = 0;
    let length = 0;
    let previous = '';
    for (const token of tokens) {
        const closing = token === '}' || token === ']';
        const afterOpening = previous === '{' || previous === '[';
        if (closing) depth--;

        const newline = previous === ',' || (closing ? !afterOpening : afterOpening);
        const prefixLength = newline ? 1 + depth * 2 : previous === ':' ? 1 : 0;
        length += prefixLength + token.length;
        if (length > 1_000_000) throw new RangeError('Formatted output is too large. Try Minify.');

        if (newline) output.push('\n', ' '.repeat(depth * 2));
        else if (prefixLength) output.push(' ');
        output.push(token);
        if (token === '{' || token === '[') depth++;
        previous = token;
    }
    return output.join('');
}
