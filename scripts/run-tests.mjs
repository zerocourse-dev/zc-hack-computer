// ZeroCourse test orchestrator for zc-hack-computer.
//
// Grades all six Nand2Tetris Part I projects and writes test-results.json
// in the schema the ZeroCourse grading pipeline stores. You never need to
// touch this file.
//
// Requires the Nand2Tetris web-ide toolchain built at .n2t/web-ide
// (run scripts/setup.sh once). Node 22+.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const N2T = process.env.N2T_HOME || join(ROOT, ".n2t", "web-ide");

if (!existsSync(join(N2T, "cli", "dist", "index.js"))) {
  console.error(
    `Nand2Tetris toolchain not found at ${N2T} — run scripts/setup.sh first.`,
  );
  process.exit(2);
}

const sim = async (p) => import(pathToFileURL(join(N2T, "simulator", "build", p)).href);
const { TST } = await sim("languages/tst.js");
const { HDL } = await sim("languages/hdl.js");
const { CPUTest } = await sim("test/cputst.js");
const { ChipTest } = await sim("test/chiptst.js");
const { build: buildChip } = await sim("chip/builder.js");
const { ROM } = await sim("cpu/memory.js");
const { loadAsm } = await sim("loader.js");
const jiffies = (p) => import(pathToFileURL(join(N2T, "node_modules", "@davidsouther", "jiffies", "lib", "esm", p)).href);
const { Ok, isErr, Err } = await jiffies("result.js");
const { FileSystem } = await jiffies("fs.js");
const { NodeFileSystemAdapter } = await jiffies("fs_node.js");

const CHIP_PROJECTS = {
  "01": ["Not", "And", "Or", "Xor", "Mux", "DMux", "Not16", "And16", "Or16", "Mux16", "Or8Way", "Mux4Way16", "Mux8Way16", "DMux4Way", "DMux8Way"],
  "02": ["HalfAdder", "FullAdder", "Add16", "Inc16", "ALU"],
  "03": ["Bit", "Register", "RAM8", "RAM64", "RAM512", "RAM4K", "RAM16K", "PC"],
};

const examples = [];
const started = Date.now();
const record = (project, name, passed, message) => {
  examples.push({
    description: name,
    full_description: `Project ${project}: ${name}`,
    status: passed ? "passed" : "failed",
    file_path: `projects/${project}`,
    line_number: null,
    run_time: 0,
    exception: passed ? null : message,
  });
  console.log(`Project ${project} — ${name}: ${passed ? "PASS" : "FAIL"}${passed ? "" : ` (${message})`}`);
};

// ---- Projects 1, 2, 3, 5: HDL chips via the official grader ----------------
for (const [project, chips] of Object.entries(CHIP_PROJECTS)) {
  const dir = join(ROOT, "projects", project);
  let out = "";
  try {
    out = execFileSync("node", [join(N2T, "cli", "dist", "index.js"), "grade", dir], {
      encoding: "utf8",
      timeout: 300_000,
    });
  } catch (err) {
    // Grader exits 1 when any chip fails — the output still has per-chip lines.
    out = `${err.stdout ?? ""}${err.stderr ?? ""}`;
  }
  const results = new Map();
  for (const line of out.split("\n")) {
    const m = line.match(/^Test (\w+): (Passed|Failed)(?: \((.*)\))?/);
    if (m) results.set(m[1], { pass: m[2] === "Passed", msg: m[3] || "output differs from the canonical .cmp" });
  }
  for (const chip of chips) {
    const r = results.get(chip);
    if (!r) {
      record(project, `${chip}.hdl`, false, "chip did not produce a test result (missing file or HDL parse error)");
    } else {
      record(project, `${chip}.hdl`, r.pass, r.msg);
    }
  }
}

// ---- Project 5: Memory, CPU, Computer via the chip simulator ---------------
// The official `grade` path can't run these headless: CPU.cmp uses wildcard
// columns (strict string compare always fails) and Memory.tst blocks on real
// key presses. We run the official scripts directly (Memory's minus its two
// interactive keyboard waits — MemoryAuto.tst) with a wildcard-aware compare.
const wildcardCompare = (cmpText, outText) => {
  const norm = (t) => t.replace(/\r\n/g, "\n").split("\n").map((l) => l.trim()).filter((l) => l);
  const want = norm(cmpText);
  const got = norm(outText);
  if (want.length !== got.length) return `output has ${got.length} lines, expected ${want.length}`;
  for (let i = 0; i < want.length; i++) {
    const wf = want[i].split("|");
    const gf = got[i].split("|");
    if (wf.length !== gf.length) return `line ${i + 1}: column count differs`;
    for (let j = 0; j < wf.length; j++) {
      if (wf[j].includes("*")) continue;
      if (wf[j].trim() !== gf[j].trim()) {
        return `line ${i + 1}: got ${JSON.stringify(got[i])}, want ${JSON.stringify(want[i])}`;
      }
    }
  }
  return null;
};

const P5_DIR = join(ROOT, "projects", "05");
const runP5ChipTest = async (hdlName, tstName, cmpName) => {
  const fs = new FileSystem(new NodeFileSystemAdapter());
  fs.cd(P5_DIR);
  const hdlText = readFileSync(join(P5_DIR, `${hdlName}.hdl`), "utf8");
  const tstText = readFileSync(join(P5_DIR, tstName), "utf8");
  const cmpText = readFileSync(join(P5_DIR, cmpName), "utf8");
  const maybeHdl = HDL.parse(hdlText);
  if (isErr(maybeHdl)) throw new Error(`${hdlName}.hdl parse error: ${Err(maybeHdl).message ?? ""}`);
  const maybeChip = await buildChip({ parts: Ok(maybeHdl), fs });
  if (isErr(maybeChip)) throw new Error(`${hdlName}.hdl build error: ${Err(maybeChip).message ?? Err(maybeChip)}`);
  const maybeTst = TST.parse(tstText);
  if (isErr(maybeTst)) throw new Error(`cannot parse ${tstName}`);
  const maybeTest = ChipTest.from(Ok(maybeTst));
  if (isErr(maybeTest)) throw new Error(`cannot build test ${tstName}: ${Err(maybeTest).message}`);
  const test = Ok(maybeTest).with(Ok(maybeChip)).setFileSystem(fs);
  test.dir = P5_DIR;
  await test.run();
  const mismatch = wildcardCompare(cmpText, test.log());
  if (mismatch) throw new Error(`${tstName}: ${mismatch}`);
};

for (const { hdl, tst, cmp, label } of [
  { hdl: "Memory", tst: "MemoryAuto.tst", cmp: "MemoryAuto.cmp", label: "Memory.hdl (official test, keyboard steps run interactively)" },
  { hdl: "CPU", tst: "CPU.tst", cmp: "CPU.cmp", label: "CPU.hdl (official test)" },
  { hdl: "Computer", tst: "ComputerAdd.tst", cmp: "ComputerAdd.cmp", label: "Computer.hdl runs Add.hack" },
  { hdl: "Computer", tst: "ComputerMax.tst", cmp: "ComputerMax.cmp", label: "Computer.hdl runs Max.hack" },
  { hdl: "Computer", tst: "ComputerRect.tst", cmp: "ComputerRect.cmp", label: "Computer.hdl runs Rect.hack" },
]) {
  try {
    await runP5ChipTest(hdl, tst, cmp);
    record("05", label, true);
  } catch (err) {
    record("05", label, false, String(err.message ?? err));
  }
}

// ---- Project 4: assembly programs on the CPU emulator ----------------------
const runCpuTest = async (name) => {
  const dir = join(ROOT, "projects", "04");
  const tstText = readFileSync(join(dir, `${name}.tst`), "utf8");
  const cmpText = readFileSync(join(dir, `${name}.cmp`), "utf8");
  const parsed = TST.parse(tstText);
  if (isErr(parsed)) throw new Error(`cannot parse ${name}.tst`);
  const maybeTest = CPUTest.from(Ok(parsed), {
    dir: join(dir, `${name}.tst`),
    doLoad: async (path) => {
      const src = readFileSync(join(dir, String(path).split("/").pop()), "utf8");
      const rom = new ROM();
      rom.loadBytes(await loadAsm(src));
      return rom;
    },
    requireLoad: false,
  });
  if (isErr(maybeTest)) throw new Error(Err(maybeTest).message);
  const test = Ok(maybeTest);
  await test.run();
  const got = test.log().trim();
  const want = cmpText.trim();
  if (got !== want) {
    const gotLines = got.split("\n");
    const wantLines = want.split("\n");
    const i = wantLines.findIndex((l, idx) => gotLines[idx] !== l);
    throw new Error(`output differs from ${name}.cmp at line ${i + 1}: got ${JSON.stringify(gotLines[i] ?? "<missing>")}, want ${JSON.stringify(wantLines[i])}`);
  }
};

for (const { name, label } of [
  { name: "Mult", label: "Mult.asm computes R2 = R0 * R1" },
  { name: "FillAutomatic", label: "Fill.asm blackens/clears the screen on key press/release" },
]) {
  try {
    await runCpuTest(name);
    record("04", label, true);
  } catch (err) {
    record("04", label, false, String(err.message ?? err));
  }
}

// ---- Project 6: the assembler, diffed against canonical output -------------
const ASSEMBLER = join(ROOT, "projects", "06", "assembler.rb");
const P6 = [
  { asm: "Add.asm", note: "no symbols beyond predefined" },
  { asm: "MaxL.asm", note: "symbol-less conditional jumps" },
  { asm: "RectL.asm", note: "symbol-less screen drawing" },
  { asm: "Max.asm", note: "labels + variables" },
  { asm: "Rect.asm", note: "labels + variables" },
  { asm: "Pong.asm", note: "27k-instruction stress test" },
];
for (const { asm, note } of P6) {
  const expected = readFileSync(join(ROOT, "projects", "06", "expected", asm.replace(".asm", ".hack")), "utf8").trim();
  const res = spawnSync("ruby", [ASSEMBLER, join(ROOT, "projects", "06", "fixtures", asm)], {
    encoding: "utf8",
    timeout: 120_000,
  });
  if (res.status !== 0) {
    record("06", `assembler translates ${asm} (${note})`, false, (res.stderr || "assembler exited nonzero").trim().split("\n").slice(-3).join(" | "));
    continue;
  }
  const got = res.stdout.trim();
  if (got === expected) {
    record("06", `assembler translates ${asm} (${note})`, true);
  } else {
    const gotLines = got.split("\n");
    const wantLines = expected.split("\n");
    const i = wantLines.findIndex((l, idx) => gotLines[idx] !== l);
    record("06", `assembler translates ${asm} (${note})`, false, `first difference at instruction ${i + 1}: got ${gotLines[i] ?? "<missing>"}, want ${wantLines[i]}`);
  }
}

// ---- Report -----------------------------------------------------------------
const failures = examples.filter((e) => e.status === "failed").length;
writeFileSync(
  join(ROOT, "test-results.json"),
  JSON.stringify(
    {
      version: "ZeroCourse Nand2Tetris Runner",
      examples,
      summary: {
        duration: (Date.now() - started) / 1000,
        example_count: examples.length,
        failure_count: failures,
        pending_count: 0,
      },
      summary_line: `${examples.length} examples, ${failures} failures`,
    },
    null,
    2,
  ),
);
console.log(`\n${examples.length} examples, ${failures} failures`);
process.exit(failures > 0 ? 1 : 0);
