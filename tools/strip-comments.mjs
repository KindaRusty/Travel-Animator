// Takes the comments out of a JavaScript module. Only comments that have their lines to themselves go, so no code
// moves; licence notices stay. It reads strings, templates and regular expressions to know what is a comment.

// After these a slash starts a regular expression; after a name, a number or a closing bracket it divides.
const BEFORE_REGEX =
  /(^|[-+*/%=&|^!~?:;,([{}<>]|\b(return|typeof|instanceof|in|of|new|delete|void|throw|case|do|else|yield|await))$/;
const LICENCE = /@license|@preserve|SPDX-|Copyright/;

export function withoutComments(source) {
  const cut = []; // [from, to] of the lines that go.
  const depths = []; // Open braces inside each `${`.
  let braces = 0,
    last = '', // The code before, without spaces and comments: its end is enough.
    i = 0;
  /** Reads on to the end of a string, template text or regular expression; true when a `${` opens. */
  const skip = end => {
    for (let set = false; ++i < source.length; ) {
      const c = source[i];
      if (c === '\\') i++;
      else if (end === '/' && (c === '[' || c === ']')) set = c === '[';
      else if (c === end && !set) return false;
      else if (end === '`' && c === '$' && source[i + 1] === '{') return (i++, true);
    }
    throw new Error('A string or regular expression does not end');
  };
  const comment = (from, to) => {
    const start = source.lastIndexOf('\n', from) + 1;
    let end = source.indexOf('\n', to);
    end = end < 0 ? source.length : end + 1;
    if (source.slice(start, from).trim() || source.slice(to, end).trim()) return;
    if (!LICENCE.test(source.slice(from, to))) cut.push([start, end]);
  };
  const template = () => {
    if (skip('`')) {
      depths.push(braces);
      braces = 0;
      last = '{';
    } else last = ')';
  };
  for (; i < source.length; i++) {
    const c = source[i],
      next = source[i + 1];
    if (/\s/.test(c)) continue;
    if (c === '/' && (next === '/' || next === '*')) {
      const from = i;
      const found = source.indexOf(next === '/' ? '\n' : '*/', i + 2);
      if (found < 0 && next === '*') throw new Error('A comment does not end');
      const to = next === '*' ? found + 2 : found < 0 ? source.length : found;
      comment(from, to);
      i = to - 1;
    } else if (c === '"' || c === "'" || (c === '/' && BEFORE_REGEX.test(last))) {
      skip(c);
      last = ')';
    } else if (c === '`') template();
    else if (c === '}' && !braces && depths.length) {
      braces = depths.pop();
      template(); // Back in the text of the template; the brace stands where its backtick did.
    } else {
      if (c === '{') braces++;
      if (c === '}') braces--;
      // A space between two words must stay, or `return x` reads as one name.
      last = (/[\w$]/.test(c) && /\s/.test(source[i - 1]) ? last + ' ' + c : last + c).slice(-12);
    }
  }
  let out = '',
    done = 0;
  for (const [from, to] of cut) {
    if (from < done) continue;
    out += source.slice(done, from);
    done = to;
  }
  return out + source.slice(done);
}
