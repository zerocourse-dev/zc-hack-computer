# Hack Computer — Nand2Tetris Part I

Build a working computer from NAND gates up: 31 chips in HDL, two assembly
programs, and an assembler. This is the complete Part I project sequence of
[Nand2Tetris](https://www.nand2tetris.org/) (Nisan & Schocken, *The Elements
of Computing Systems*), wired into ZeroCourse's grading pipeline.

Everything you submit is verified against the official test scripts — the
same `.tst`/`.cmp` pairs the course authors publish.

## The six projects

| Project | Directory | You build | Verified by |
|---|---|---|---|
| 1 — Boolean logic | `projects/01/` | 15 gates: Not, And, Or, Xor, Mux, DMux + 16-bit/multi-way variants | official chip tests |
| 2 — Boolean arithmetic | `projects/02/` | HalfAdder, FullAdder, Add16, Inc16, **ALU** | official chip tests |
| 3 — Sequential logic | `projects/03/` | Bit, Register, RAM8→RAM16K, PC | official chip tests |
| 4 — Machine language | `projects/04/` | `Mult.asm`, `Fill.asm` | CPU emulator + `.cmp` |
| 5 — Computer architecture | `projects/05/` | Memory, **CPU**, Computer | official chip tests |
| 6 — Assembler | `projects/06/` | `assembler.rb` | output diffed against canonical `.hack` (incl. 27k-instruction Pong) |

Work in order — project 2 uses your project-1 gates, the CPU uses your ALU.

## Getting started

You need **Node 22+**, **Ruby 3.x**, and **git**.

```bash
bash scripts/setup.sh        # one-time: builds the official MIT-licensed
                             # Nand2Tetris toolchain into .n2t/ (~2 min)
node scripts/run-tests.mjs   # grade all six projects
```

Every `.hdl` file is the official stub — replace the
`//// Replace this comment with your code.` line with your PARTS.

You can also develop chips interactively in the
[official web IDE](https://nand2tetris.github.io/web-ide/) and paste your
HDL back into these files — the grader here runs the identical tests.

## Project 4 notes

- `Mult.asm`: compute `R2 = R0 * R1` (R0, R1 ≥ 0). The grader runs the
  official `Mult.tst`.
- `Fill.asm`: infinite loop — blacken the 512×256 screen while any key is
  held, clear it when released. Graded with `FillAutomatic.tst` (simulated
  key presses); run it interactively in the web IDE to *see* it work.

## Project 6 notes

`projects/06/fixtures/` holds the canonical test programs (Add, Max, Rect,
Pong + their symbol-less `L` variants). Your assembler must print one
16-bit binary string per line to STDOUT:

```bash
ruby projects/06/assembler.rb projects/06/fixtures/Add.asm
```

Start with the symbol-less programs (`Add`, `MaxL`, `RectL`), then add the
symbol table for `Max`, `Rect`, and the Pong stress test.

## After the build: the written half

Your ZeroCourse submission also asks four questions — how the ALU knows
whether to add or subtract, how RAM remembers after the clock edge, how
your CPU implements fetch-decode-execute, and why the assembler needs two
passes. Answer them in `NOTES.md` referencing **your own chips**. The AI
review reads them together with your HDL.

## Tips

- The ALU is the project's heart: build it from the truth-table columns
  (zx, nx, zy, ny, f, no) one control bit at a time.
- Sequential chips (project 3) are built on the given DFF — think in terms
  of "feedback through a Mux".
- The CPU diagram in Chapter 5 is a wiring spec: every arrow becomes a pin
  connection. Decode `instruction[15]` first (A- vs C-instruction).
- Assembler: two passes. Pass 1 records `(LABEL)` addresses; pass 2
  translates, allocating variables from RAM[16].
