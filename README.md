# Fastest Bulk IBAN Checksum Validator in Node

![Bounty](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)
![Rank](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/xiaoxiao87ns/makefun-iban-validator/rank.svg)
![Reward](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/xiaoxiao87ns/makefun-iban-validator/reward.svg)

A single-pass byte-loop IBAN validator for the make.fun bounty
[Fastest Bulk IBAN Checksum Validator in Node](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9).
For each input line it strips spaces, upper-cases, and answers
`<CC> VALID`, `<CC> INVALID`, or `XX INVALID` when the first two
characters are not both ASCII letters. A line is valid when it is
15-34 characters, matches `/^[A-Z]{2}\d{2}[A-Z0-9]+$/`, and passes the
ISO 13616 mod-97 checksum (first four characters moved to the end,
A-Z replaced by 10-35, result congruent to 1 mod 97). The program makes
one pass over the input bytes with a 256-entry classification table,
folds characters from position 4 onward into a running remainder that
is only reduced mod 97 once it passes 10^7, skips to the newline as
soon as a line's answer is determined, and writes all answers from a
preallocated buffer in a single write -- no per-line strings, no regex,
no BigInt.

## How to run

Requires Node.js 22. Put one candidate IBAN per line in
`input/<id>.in` (or `/input/<id>.in` in the grading container), then:

```sh
node main.ts
```

Answers are written to `output/<id>.out` (or `/output/<id>.out`).
The `MAKEFUN_INPUT_DIR` and `MAKEFUN_OUTPUT_DIR` environment variables
override both directories when set.
