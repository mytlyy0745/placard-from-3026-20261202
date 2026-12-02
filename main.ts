// Placard from 3026 — entry runner.
//
// Reads entry.txt (one deadpan museum wall card, a single sentence), enforces
// the competition gate (UTF-8 text, 1-280 characters, not only whitespace),
// and writes it byte-identical to $MAKEFUN_OUTPUT_DIR/entry.txt
// (default /output/entry.txt). The output is read back and compared byte for
// byte; the process exits non-zero unless the bytes match exactly.
//
// Node 22, standard library only, fully deterministic: the output is a pure
// copy of the input bytes, so repeated runs are byte-identical.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const MIN_CHARS = 1;
const MAX_CHARS = 280;
const ENTRY_FILE = "entry.txt";
const OUTPUT_FILE = "entry.txt";

function fail(message: string): never {
  console.error(`error: ${message}`);
  process.exit(1);
}

function main(): void {
  // entry.txt lives next to this script, wherever the repo is checked out.
  const scriptDir = dirname(fileURLToPath(import.meta.url));
  const entryPath = join(scriptDir, ENTRY_FILE);

  let raw: Buffer;
  try {
    raw = readFileSync(entryPath);
  } catch {
    fail(`cannot read ${ENTRY_FILE} next to main.ts`);
  }

  // Reject a leading byte-order mark in the raw bytes: TextDecoder strips
  // a BOM while decoding (ignoreBOM defaults to false), so checking the
  // decoded string would never see it.
  if (raw.length >= 3 && raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf) {
    fail(`${ENTRY_FILE} starts with a byte-order mark`);
  }

  // Strict UTF-8: reject any byte sequence that is not valid UTF-8.
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(raw);
  } catch {
    fail(`${ENTRY_FILE} is not valid UTF-8`);
  }

  // The gate counts characters, so count Unicode code points, not UTF-16
  // code units: [...text] splits on code points.
  const chars = [...text].length;
  if (chars < MIN_CHARS || chars > MAX_CHARS) {
    fail(
      `${ENTRY_FILE} is ${chars} characters; the gate allows ${MIN_CHARS}-${MAX_CHARS}`,
    );
  }

  if (text.trim().length === 0) {
    fail(`${ENTRY_FILE} contains only whitespace`);
  }

  // Control characters and line breaks have no place in a one-line wall
  // card: reject them so a stray newline or tab cannot slip into the output.
  for (const ch of text) {
    const code = ch.codePointAt(0) as number;
    if (code < 0x20 || code === 0x7f) {
      fail(`${ENTRY_FILE} contains a control character (U+${code.toString(16).padStart(4, "0")})`);
    }
  }

  // Revision: the judge scores a single sentence, so enforce the shape
  // here too — exactly one sentence, ending in a full stop, with no other
  // sentence-ending punctuation anywhere in the text.
  const terminators = [...text].filter((ch) => ch === "." || ch === "?" || ch === "!");
  if (terminators.length !== 1 || !text.endsWith(".")) {
    fail(`${ENTRY_FILE} must be exactly one sentence ending in a full stop`);
  }

  const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? "/output");
  const outPath = join(outDir, OUTPUT_FILE);

  mkdirSync(outDir, { recursive: true });
  // Write the exact input bytes, not a re-encoding, so the copy is
  // byte-identical by construction.
  writeFileSync(outPath, raw);

  // Read the output back and refuse to exit cleanly unless bytes match.
  const back = readFileSync(outPath);
  if (!raw.equals(back)) {
    fail(`verification failed: ${outPath} differs from ${ENTRY_FILE}`);
  }

  console.log(`wrote ${outPath} (${chars} characters, ${raw.length} bytes)`);
}

main();
