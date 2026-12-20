// Fastest Bulk IBAN Checksum Validator in Node
//
// Reads the single /input/<id>.in file (one candidate IBAN per line) and
// writes one answer line per input line to /output/<id>.out:
// "<CC> VALID", "<CC> INVALID", or "XX INVALID" when the first two
// non-space characters are not both ASCII letters.
//
// A line is valid when, after removing spaces and upper-casing, it is
// 15..34 characters, matches /^[A-Z]{2}\d{2}[A-Z0-9]+$/, and the
// ISO 13616 mod-97 check passes: move the first four characters to the
// end, replace A-Z with 10-35, and the resulting integer is 1 mod 97.
//
// Version 2: one pass over the input bytes, no per-line strings.
// A 256-entry table classifies each byte: digits keep 0-9, letters of
// either case become 10-35 (their mod-97 value), space and newline get
// their own codes, every other ASCII byte and every UTF-8 lead byte is
// a "bad character", and UTF-8 continuation bytes are ignored so a
// non-ASCII character counts once. Characters from position 4 on are
// folded into a running remainder first; the first four characters are
// folded in at the end of the line, which is exactly the rearranged
// order the checksum needs. The remainder is only reduced mod 97 once
// it passes 10^7, so most characters cost one multiply-add and the
// accumulator always stays a small integer. As soon as a line's answer
// is determined (a bad character, a non-letter in the first two
// positions, a letter in the check digits, or a 35th character), the
// rest of the line is skipped with a tight scan for the newline.
// Answers are written as bytes into a preallocated buffer and flushed
// with a single write at the end.

import fs from 'node:fs';

// Input/output directories: environment variables win (the grader sets
// them); otherwise /input and /output in the grading container, falling
// back to ./input and ./output for local runs.
let inDir = process.env.MAKEFUN_INPUT_DIR;
let outDir = process.env.MAKEFUN_OUTPUT_DIR;
if (!inDir) inDir = fs.existsSync('/input') ? '/input' : './input';
if (!outDir) outDir = inDir === '/input' ? '/output' : './output';

const name = fs.readdirSync(inDir).find((f) => f.endsWith('.in'));
const id = name.slice(0, -3);
const buf = fs.readFileSync(inDir + '/' + name);
const n = buf.length;

// Byte classification table (see header comment).
const T = new Uint8Array(256).fill(38); // 38 = bad character
for (let d = 0; d < 10; d++) T[48 + d] = d; // '0'-'9' -> 0-9
for (let l = 0; l < 26; l++) {
  T[65 + l] = 10 + l; // 'A'-'Z' -> 10-35
  T[97 + l] = 10 + l; // 'a'-'z' -> 10-35 (upper-casing folded in)
}
T[32] = 36; // space: skip
T[10] = 37; // newline: end of line
for (let b = 128; b < 192; b++) T[b] = 40; // UTF-8 continuation: ignore
// UTF-8 lead bytes (192-255) stay 38: one bad character each.

// Output buffer, grown by doubling if a run of short lines needs more
// than one output byte per input byte.
let cap = n + 1024;
if (cap < 65536) cap = 65536;
let out = Buffer.allocUnsafe(cap);
let op = 0;

// Per-line state, reset at every newline.
let pos = 0; // non-space characters seen so far in this line
let acc = 0; // running remainder over characters from position 4 on
let bad = 0; // pattern already broken; answer is INVALID
let c0 = 0; // first country letter as an ASCII code, 0 if not a letter
let c1 = 0; // second country letter, likewise
let a0 = 0; // mod-97 values of the first four characters
let a1 = 0;
let a2 = 0;
let a3 = 0;

for (let i = 0; i < n; i++) {
  const v = T[buf[i]];
  if (v < 36) {
    // Digit (0-9) or letter (10-35).
    if (pos > 3) {
      if (pos < 34) {
        acc = v < 10 ? acc * 10 + v : acc * 100 + v;
        if (acc > 10000000) acc %= 97;
        pos++;
      } else {
        // 35th character: too long whatever follows.
        bad = 1;
        while (i < n && buf[i] !== 10) i++;
        i--;
      }
    } else if (pos === 0) {
      if (v >= 10) {
        c0 = v + 55;
        a0 = v;
        pos = 1;
      } else {
        // Digit first: XX INVALID whatever follows.
        bad = 1;
        while (i < n && buf[i] !== 10) i++;
        i--;
      }
    } else if (pos === 1) {
      if (v >= 10) {
        c1 = v + 55;
        a1 = v;
        pos = 2;
      } else {
        // Digit second: XX INVALID whatever follows.
        bad = 1;
        while (i < n && buf[i] !== 10) i++;
        i--;
      }
    } else if (pos === 2) {
      if (v < 10) {
        a2 = v;
        pos = 3;
      } else {
        // Letter in the check digits.
        bad = 1;
        while (i < n && buf[i] !== 10) i++;
        i--;
      }
    } else {
      // pos === 3
      if (v < 10) {
        a3 = v;
        pos = 4;
      } else {
        bad = 1;
        while (i < n && buf[i] !== 10) i++;
        i--;
      }
    }
  } else if (v === 36) {
    // Space: stripped, nothing to do.
  } else if (v === 37) {
    // Newline: emit this line's answer and reset.
    if (op + 11 > cap) {
      const bigger = Buffer.allocUnsafe(cap * 2);
      out.copy(bigger, 0, 0, op);
      out = bigger;
      cap *= 2;
    }
    let valid = 0;
    if (!bad && c0 !== 0 && c1 !== 0 && pos >= 15 && pos <= 34) {
      // Fold the first four characters in last (the rearrangement).
      let r = (acc * 100 + a0) % 97;
      r = (r * 100 + a1) % 97;
      r = (r * 10 + a2) % 97;
      r = (r * 10 + a3) % 97;
      valid = r === 1 ? 1 : 0;
    }
    if (c0 !== 0 && c1 !== 0) {
      out[op++] = c0;
      out[op++] = c1;
    } else {
      out[op++] = 88; // 'X'
      out[op++] = 88;
    }
    out[op++] = 32; // ' '
    if (valid) {
      out[op++] = 86; // VALID\n
      out[op++] = 65;
      out[op++] = 76;
      out[op++] = 73;
      out[op++] = 68;
      out[op++] = 10;
    } else {
      out[op++] = 73; // INVALID\n
      out[op++] = 78;
      out[op++] = 86;
      out[op++] = 65;
      out[op++] = 76;
      out[op++] = 73;
      out[op++] = 68;
      out[op++] = 10;
    }
    pos = 0;
    acc = 0;
    bad = 0;
    c0 = 0;
    c1 = 0;
  } else if (v === 38) {
    // Bad character (punctuation or non-ASCII): the answer is INVALID,
    // with CC already known if it comes after the first two characters
    // and XX if it is one of them, so skip to the newline.
    bad = 1;
    while (i < n && buf[i] !== 10) i++;
    i--;
  }
  // v === 40: UTF-8 continuation byte, part of the bad character that
  // its lead byte already counted; ignore it.
}

// The spec ends every line with LF, but answer a final unterminated
// line too rather than dropping it.
if (n > 0 && buf[n - 1] !== 10) {
  if (op + 11 > cap) {
    const bigger = Buffer.allocUnsafe(cap * 2);
    out.copy(bigger, 0, 0, op);
    out = bigger;
    cap *= 2;
  }
  let valid = 0;
  if (!bad && c0 !== 0 && c1 !== 0 && pos >= 15 && pos <= 34) {
    let r = (acc * 100 + a0) % 97;
    r = (r * 100 + a1) % 97;
    r = (r * 10 + a2) % 97;
    r = (r * 10 + a3) % 97;
    valid = r === 1 ? 1 : 0;
  }
  if (c0 !== 0 && c1 !== 0) {
    out[op++] = c0;
    out[op++] = c1;
  } else {
    out[op++] = 88;
    out[op++] = 88;
  }
  out[op++] = 32;
  if (valid) {
    out[op++] = 86;
    out[op++] = 65;
    out[op++] = 76;
    out[op++] = 73;
    out[op++] = 68;
    out[op++] = 10;
  } else {
    out[op++] = 73;
    out[op++] = 78;
    out[op++] = 86;
    out[op++] = 65;
    out[op++] = 76;
    out[op++] = 73;
    out[op++] = 68;
    out[op++] = 10;
  }
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outDir + '/' + id + '.out', out.subarray(0, op));
