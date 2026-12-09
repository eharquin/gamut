import Algebra from "ganja.js";
import { describe, expect, it } from "vitest";
import {
  CGA2_BASIS,
  CGA2_DISPLAY_FIXTURES,
  CGA2_INTERPRETATION_FIXTURES,
  CGA2_NULL_FRAME,
  CGA2_OPERATION_FIXTURES,
  type Cga2Coefficients,
  type Cga2InterpretationFixture,
  type Cga2Kind,
} from "./cga2ReferenceFixtures";

/*
 * Cross-checks the fixtures, computed with Kingdon by
 * `scripts/cga2-reference-fixtures.py`, against ganja.js `Cl(3,1)`, the
 * library the future engine is expected to wrap. The library is evidence, not
 * authority: the products are ganja's, and every formula of the convention
 * (duality, regressive product, sandwich, constructors, classification) is
 * written out here again from `docs/specifications/cga-conventions.md`,
 * independently of the generator. The exponential is checked against the
 * power series.
 */

const Cga2 = Algebra({ p: 3, q: 1, r: 0, baseType: Float64Array });
type Value = InstanceType<typeof Cga2>;
type BladeName = (typeof CGA2_BASIS)[number];

const value = (coefficients: Cga2Coefficients): Value => new Cga2(coefficients);
const blade = (name: BladeName): Value => {
  const coefficients = new Array<number>(16).fill(0);
  coefficients[CGA2_BASIS.indexOf(name)] = 1;
  return value(coefficients);
};
const scalar = (s: number): Value =>
  value([s, ...new Array<number>(15).fill(0)]);
const coefficientsOf = (v: Value): number[] =>
  Array.from(v as Iterable<number>);
const coefficient = (v: Value, name: BladeName): number =>
  coefficientsOf(v)[CGA2_BASIS.indexOf(name)];

const add = (...values: Value[]): Value => values.reduce((a, b) => a.Add(b));
const scale = (s: number, v: Value): Value => v.Scale(s);
const mul = (a: Value, b: Value): Value => a.Mul(b);
const wedge = (a: Value, b: Value): Value => a.Wedge(b);
const reverse = (a: Value): Value => a.Reverse;

const GRADE = CGA2_BASIS.map((name) => (name === "e" ? 0 : name.length - 1));
const gradePart = (a: Value, k: number): Value =>
  value(coefficientsOf(a).map((c, i) => (GRADE[i] === k ? c : 0)));
const scalarPart = (a: Value): number => coefficientsOf(a)[0];
const largest = (c: readonly number[]): number =>
  c.reduce((m, x) => Math.max(m, Math.abs(x)), 0);

const [e1, e2, e3, e4, e12, e34, ps] = (
  ["e1", "e2", "e3", "e4", "e12", "e34", "e1234"] as const
).map(blade);
const n0 = scale(0.5, add(e4, scale(-1, e3)));
const ninf = add(e3, e4);

// Section 5: `!A = A * ps`; `A & B = !((!A) ^ (!B))`.
const dual = (a: Value): Value => mul(a, ps);
const regressive = (a: Value, b: Value): Value => dual(wedge(dual(a), dual(b)));
// Section 6: `V >>> A = V * A * ~V`.
const sandwich = (v: Value, a: Value): Value => mul(mul(v, a), reverse(v));
// Section 4, for a blade `a` of grade j and a blade `b` of grade k.
const leftContraction = (a: Value, j: number, b: Value, k: number): Value =>
  gradePart(mul(a, b), k - j);
// Section 7.
const cliffordConjugate = (a: Value): Value =>
  value(
    coefficientsOf(a).map((c, i) =>
      GRADE[i] === 1 || GRADE[i] === 2 ? -c : c,
    ),
  );
const norm = (a: Value): Value =>
  scalar(Math.sqrt(Math.abs(scalarPart(mul(a, cliffordConjugate(a))))));
const inverse = (a: Value): Value =>
  scale(1 / scalarPart(mul(a, reverse(a))), reverse(a));
// Section 9: constructors.
const point = (x: number, y: number): Value =>
  add(n0, scale(x, e1), scale(y, e2), scale(0.5 * (x * x + y * y), ninf));
const dualCircle = (x: number, y: number, r: number): Value =>
  add(point(x, y), scale(-0.5 * r * r, ninf));
const circle = (x: number, y: number, r: number): Value =>
  scale(-1, mul(dualCircle(x, y, r), ps));
const dualLine = (a: number, b: number, c: number): Value =>
  add(scale(a, e1), scale(b, e2), scale(-c, ninf));
const line = (a: number, b: number, c: number): Value =>
  scale(-1, mul(dualLine(a, b, c), ps));

/** The power series of section 8, to measure the closed form against. */
function seriesExp(x: Value): Value {
  let sum = scalar(1);
  let term = scalar(1);
  for (let k = 1; k < 60; k += 1) {
    term = scale(1 / k, mul(term, x));
    sum = add(sum, term);
  }
  return sum;
}

const unitCircle = circle(0, 0, 1);
const rotor = seriesExp(scale(-Math.PI / 4, e12));
const translator = seriesExp(
  scale(-0.5, wedge(add(scale(3, e1), scale(-1, e2)), ninf)),
);
const dilator = seriesExp(scale(0.5 * Math.log(2), wedge(n0, ninf)));
const rotate30 = seriesExp(scale(-Math.PI / 12, e12));
const general = add(
  scale(0.7, e12),
  scale(0.3, wedge(n0, ninf)),
  scale(0.2, wedge(add(e1, scale(2, e2)), ninf)),
);
const [p00, p20, p02] = [point(0, 0), point(2, 0), point(0, 2)];

const OPERATIONS: Record<string, () => Value> = {
  "generator-square-e1": () => mul(e1, e1),
  "generator-square-e3": () => mul(e3, e3),
  "generator-square-e4": () => mul(e4, e4),
  "anticommute-e34": () => mul(e3, e4),
  "anticommute-e43": () => mul(e4, e3),
  pseudoscalar: () => ps,
  "pseudoscalar-square": () => mul(ps, ps),
  n0: () => n0,
  ninf: () => ninf,
  "n0-square": () => mul(n0, n0),
  "ninf-square": () => mul(ninf, ninf),
  "n0-inner-ninf": () => gradePart(mul(n0, ninf), 0),
  "n0-times-ninf": () => mul(n0, ninf),
  "n0-wedge-ninf": () => wedge(n0, ninf),
  "ninf-times-n0": () => mul(ninf, n0),
  ...Object.fromEntries(
    CGA2_BASIS.map((name) => [`dual-${name}`, () => dual(blade(name))]),
  ),
  "double-dual": () => dual(dual(add(e1, scale(2, mul(e2, e3))))),
  "point-0-0": () => point(0, 0),
  "point-1-2": () => point(1, 2),
  "point--3-0.5": () => point(-3, 0.5),
  "point-is-null": () => mul(point(1, 2), point(1, 2)),
  "point-weight": () => scale(-1, gradePart(mul(ninf, point(1, 2)), 0)),
  "point-distance": () => gradePart(mul(point(1, 2), point(4, 6)), 0),
  pair: () => wedge(point(0, 0), point(1, 0)),
  "circle-three-points": () => wedge(wedge(p00, p20), p02),
  "circle-centre-radius": () => circle(1, 1, Math.SQRT2),
  "circle-dual": () => dual(wedge(wedge(p00, p20), p02)),
  "line-two-points": () => wedge(wedge(point(0, 0), point(1, 0)), ninf),
  "line-equation": () => line(0, 1, 0),
  "line-equation-general": () => line(1, 1, -2),
  "line-dual": () => dual(line(1, 1, -2)),
  "line-through-points": () => wedge(wedge(point(2, 0), point(3, -1)), ninf),
  "flat-point": () => wedge(point(3, -1), ninf),
  "incidence-on-circle": () => wedge(point(2, 2), circle(1, 1, Math.SQRT2)),
  "incidence-off-circle": () => wedge(point(0, 1), circle(1, 1, Math.SQRT2)),
  "meet-circle-line-real": () => regressive(unitCircle, line(0, 1, -0.5)),
  "meet-circle-line-imaginary": () => regressive(unitCircle, line(0, 1, -2)),
  "meet-circles": () => regressive(unitCircle, circle(1, 0, 1)),
  "meet-lines": () => regressive(line(1, 0, 0), line(0, 1, -1)),
  rotor: () => rotor,
  "rotor-action": () => sandwich(rotor, point(1, 0)),
  translator: () => translator,
  "translator-action": () => sandwich(translator, point(1, 2)),
  dilator: () => dilator,
  "dilator-action": () => sandwich(dilator, point(1, 2)),
  // The source `exp(-pi/4 * (T >>> e12))`, without any grade projection.
  "rotation-about-point": () =>
    sandwich(
      seriesExp(
        scale(
          -Math.PI / 4,
          sandwich(seriesExp(scale(-0.5, wedge(e1, ninf))), e12),
        ),
      ),
      point(2, 0),
    ),
  "exp-general-bivector": () => seriesExp(general),
  "inversion-dual-circle": () =>
    sandwich(add(n0, scale(-0.5, ninf)), point(2, 0)),
  "inversion-direct-circle": () => sandwich(unitCircle, point(2, 0)),
  "reflection-dual-line": () => sandwich(add(e1, ninf), point(0, 0)),
  "permuted-blade": () => mul(e4, e3),
  "left-contraction": () => leftContraction(e1, 1, e12, 2),
  "left-contraction-ninf-pair": () =>
    leftContraction(ninf, 1, wedge(point(0, 0), point(1, 0)), 2),
  "inner-vector-bivector": () => gradePart(mul(e1, e12), 1),
  reverse: () => reverse(add(scalar(1), e1, e12, blade("e123"), ps)),
  "inverse-ps": () => inverse(ps),
  "inverse-e4": () => inverse(e4),
  power: () => mul(add(e1, e4), add(e1, e4)),
  "power-circle": () => mul(unitCircle, unitCircle),
  "norm-point": () => norm(point(1, 2)),
  "norm-dual-circle": () => norm(scale(2, dualCircle(1, 1, 3))),
  "norm-line": () => norm(line(3, 4, -5)),
};

const INTERPRETATIONS: Record<string, () => Value> = {
  zero: () => scalar(0),
  scalar: () => scalar(2.5),
  point: () => point(1, 2),
  "weighted-point": () => scale(2, point(-1, 3)),
  "negative-weight-point": () => scale(-1, point(1, 2)),
  "point-at-infinity": () => ninf,
  "dual-circle": () => dualCircle(1, 1, 2),
  "negative-dual-circle": () => scale(-1, dualCircle(1, 1, 2)),
  "dual-imaginary-circle": () => add(point(1, 1), scale(2, ninf)),
  "dual-line": () => dualLine(1, 1, 2),
  "scaled-dual-line": () => scale(2, dualLine(1, 1, 2)),
  circle: () => wedge(wedge(p00, p20), p02),
  "circle-clockwise": () => wedge(wedge(p00, p02), p20),
  "circle-constructor": () => circle(1, 2, 3),
  "circle-negative-radius": () => circle(1, 2, -3),
  "circle-radius-zero": () => circle(1, 2, 0),
  "imaginary-circle": () =>
    scale(-1, mul(add(point(0, 0), scale(0.5, ninf)), ps)),
  "direct-circle-computed-centre": () => scale(-1, dual(dualCircle(1, 2, 3))),
  line: () => line(1, 1, -2),
  "scaled-line": () => scale(3, line(1, 1, -2)),
  "line-at-infinity": () => mul(ninf, ps),
  "point-pair": () => wedge(point(0, 0), point(1, 0)),
  "point-pair-reversed": () => wedge(point(1, 0), point(0, 0)),
  "meet-circle-line": () => regressive(unitCircle, line(0, 1, -0.5)),
  "imaginary-point-pair": () => regressive(unitCircle, line(0, 1, -2)),
  tangent: () => regressive(unitCircle, circle(2, 0, 1)),
  "tangent-line": () => regressive(unitCircle, line(0, 1, -1)),
  "flat-point": () => wedge(point(3, -1), ninf),
  "flat-point-reversed": () => wedge(ninf, point(1, 2)),
  "flat-point-origin": () => wedge(n0, ninf),
  "meet-lines": () => regressive(line(1, 0, 0), line(0, 1, -1)),
  direction: () => wedge(add(e1, scale(2, e2)), ninf),
  "meet-parallel-lines": () => regressive(line(0, 1, 0), line(0, 1, -1)),
  "concentric-circles": () => regressive(circle(1, 2, 1), circle(1, 2, 2)),
  "pair-at-infinity-scaled": () => scale(1.5, e12),
  "half-turn": () => seriesExp(scale(-Math.PI / 2, e12)),
  pseudoscalar: () => ps,
  rotor: () => rotor,
  translator: () => translator,
  dilator: () => dilator,
  motor: () => mul(rotor, translator),
  "even-versor": () => seriesExp(general),
  "odd-versor": () =>
    mul(mul(add(e1, ninf), add(n0, scale(-0.5, ninf))), add(e2, ninf)),
  "not-a-blade": () => add(e12, e34),
  multivector: () => add(scalar(1), e1),
  "far-point": () => sandwich(rotate30, point(1000, 0)),
  "very-far-point": () => point(100000, 0),
  "far-circle": () => circle(1000, 0, 500),
  "small-circle-at-100": () => sandwich(rotate30, circle(100, 0, 0.01)),
  "small-circle-at-1000": () => circle(1000, 0, 0.1),
};

const DISPLAYS: Record<string, () => Value> = {
  "point(1, 2)": () => point(1, 2),
  "point(0, 0) ^ point(1, 0)": () => wedge(point(0, 0), point(1, 0)),
  "point(0, 0) ^ point(1, 0) ^ point(0, 1)": () =>
    wedge(wedge(point(0, 0), point(1, 0)), point(0, 1)),
  "point(0, 0) ^ point(1, 0) ^ ninf": () =>
    wedge(wedge(point(0, 0), point(1, 0)), ninf),
  "exp(-0.5 * e1 ^ ninf)": () => seriesExp(scale(-0.5, wedge(e1, ninf))),
  "n0 * ninf": () => mul(n0, ninf),
  ps: () => ps,
  e3: () => e3,
  e4: () => e4,
  "exp(-pi/4 * e12)": () => rotor,
  "exp(0.5 * log(2) * n0 ^ ninf) >>> point(1, 2)": () =>
    sandwich(dilator, point(1, 2)),
  "point(0.001, 0)": () => point(0.001, 0),
  "point(0.1, 0.2)": () => point(0.1, 0.2),
};

/**
 * Section 12, the comparison of VGA convention section 10, coefficient by
 * coefficient. A value built by several products of large coefficients, such
 * as a point 1000 units from the origin, cancels terms of the size of its
 * largest coefficient, so its bound is taken relative to that coefficient, as
 * VGA section 10 allows for accumulated operations.
 */
const BOUND = 64 * Number.EPSILON;
function expectClose(
  actual: readonly number[],
  expected: readonly number[],
  label: string,
  widen = 1,
) {
  expect(actual.length, label).toBe(expected.length);
  const size = Math.max(largest(actual), largest(expected));
  expected.forEach((e, index) => {
    const a = actual[index];
    const gap = Math.abs(a - e) / widen;
    const ok =
      gap <= BOUND + BOUND * Math.max(Math.abs(a), Math.abs(e)) ||
      gap <= BOUND + BOUND * size;
    expect(ok, `${label}[${index}]: ${a} against ${e}`).toBe(true);
  });
}

// Section 10, written again from the specification.
type Reading = Omit<
  Cga2InterpretationFixture,
  "id" | "source" | "value" | "normalized"
>;

const weightOf = (s: Value): number => -scalarPart(mul(ninf, s));

function readVector(s: Value, size: number): Reading {
  const w = weightOf(s);
  if (Math.abs(w) > 1e-10 + 1e-12 * size) {
    const centre = [coefficient(s, "e1") / w, coefficient(s, "e2") / w];
    const r2 = scalarPart(mul(s, s)) / (w * w);
    const k = size / Math.abs(w);
    if (Math.abs(r2) <= 1e-10 + 1e-13 * k * k)
      return { kind: "point", position: centre, weight: w };
    return {
      kind: r2 > 0 ? "circle" : "imaginary-circle",
      centre,
      squaredRadius: r2,
      weight: w,
    };
  }
  const [a, b] = [coefficient(s, "e1"), coefficient(s, "e2")];
  // The ninf coordinate d of a e1 + b e2 + d ninf is -(n0 | s).
  const d = -scalarPart(mul(n0, s));
  if (Math.hypot(a, b) > 1e-10 + 1e-12 * size)
    return { kind: "line", equation: [a, b, -d] };
  return { kind: "point-at-infinity" };
}

function readBivector(b: Value, size: number): Reading | undefined {
  const zero = 1e-10 + 1e-12 * size;
  if (Math.abs(coefficient(wedge(b, b), "e1234")) > 1e-10 + 1e-12 * size * size)
    return undefined;
  if (largest(coefficientsOf(wedge(b, ninf))) <= zero) {
    const s = gradePart(mul(n0, b), 1);
    const w = weightOf(s);
    if (Math.abs(w) > zero) {
      return {
        kind: "flat-point",
        position: [coefficient(s, "e1") / w, coefficient(s, "e2") / w],
        weight: w,
      };
    }
    // (x e1 + y e2) ^ ninf: x and y are the coefficients on e13 and e23.
    return {
      kind: "direction",
      direction: [coefficient(b, "e13"), coefficient(b, "e23")],
    };
  }
  const m = leftContraction(ninf, 1, b, 2);
  if (largest(coefficientsOf(m)) <= zero) {
    // a e12 + (p e1 + q e2) ^ ninf, about (-q / a, p / a).
    const a = coefficient(b, "e12");
    return {
      kind: "pair-at-infinity",
      centre: [-coefficient(b, "e23") / a, coefficient(b, "e13") / a],
      weight: a,
    };
  }
  const square = scalarPart(mul(b, b));
  const m2 = scalarPart(mul(m, m));
  const r2 = square / m2;
  const k = size / Math.sqrt(Math.abs(m2));
  const c = gradePart(mul(mul(b, ninf), b), 1);
  const centre = [
    coefficient(c, "e1") / weightOf(c),
    coefficient(c, "e2") / weightOf(c),
  ];
  if (Math.abs(r2) <= 1e-10 + 1e-13 * k * k)
    return { kind: "tangent", centre, squaredRadius: 0 };
  if (r2 < 0)
    return { kind: "imaginary-point-pair", centre, squaredRadius: r2 };
  const points = [-1, 1].map((sign) => {
    const p = gradePart(mul(add(b, scalar(sign * Math.sqrt(square))), m), 1);
    return [
      coefficient(p, "e1") / weightOf(p),
      coefficient(p, "e2") / weightOf(p),
    ];
  });
  return { kind: "point-pair", centre, squaredRadius: r2, points };
}

function readVersor(v: Value, grades: Set<number>, size: number): Cga2Kind {
  const product = coefficientsOf(mul(v, reverse(v)));
  const tolerance = 1e-10 + 1e-6;
  if (
    Math.abs(Math.abs(product[0]) - 1) > tolerance ||
    largest(product.slice(1)) > tolerance
  )
    return "multivector";
  if ([...grades].every((g) => g % 2 === 1)) return "odd-versor";
  if (![...grades].every((g) => g % 2 === 0)) return "multivector";
  if (grades.has(4)) return "even-versor";
  // Split the grade-2 part on e12, n0 ^ ninf, and the rest, which must lie
  // in the plane of e1 ^ ninf and e2 ^ ninf.
  const zero = 1e-10 + 1e-12 * size;
  const part = gradePart(v, 2);
  const rotation = Math.abs(coefficient(part, "e12")) > zero;
  const dilation = Math.abs(coefficient(part, "e34")) > zero;
  const rest = add(
    part,
    scale(-coefficient(part, "e12"), e12),
    scale(-coefficient(part, "e34"), e34),
  );
  const translation = largest(coefficientsOf(rest)) > zero;
  if (translation && largest(coefficientsOf(wedge(rest, ninf))) > zero)
    return "even-versor";
  if (dilation) return rotation || translation ? "even-versor" : "dilator";
  if (rotation) return translation ? "motor" : "rotor";
  return "translator";
}

function classify(v: Value): Reading {
  const c = coefficientsOf(v);
  const size = largest(c);
  const grades = new Set(
    c.flatMap((x, i) => (Math.abs(x) > 1e-10 + 1e-12 * size ? [GRADE[i]] : [])),
  );
  const only = (g: number) => grades.size === 1 && grades.has(g);
  if (grades.size === 0 || only(0)) return { kind: "scalar" };
  if (only(1)) {
    const read = readVector(v, size);
    return {
      form: ["circle", "imaginary-circle", "line"].includes(read.kind)
        ? "dual"
        : "direct",
      ...read,
    };
  }
  if (only(2)) {
    const read = readBivector(v, size);
    if (read) return read;
  }
  if (only(3)) {
    const read = readVector(dual(v), size);
    return {
      form: "direct",
      ...(read.kind === "point-at-infinity"
        ? { kind: "line-at-infinity" }
        : read),
    };
  }
  if (only(4)) return { kind: "pseudoscalar" };
  return { kind: readVersor(v, grades, size) };
}

/** Section 7: natural normalization, undefined when unavailable. */
function normalize(v: Value, read: Reading): Value | undefined {
  if (read.weight !== undefined) return scale(1 / Math.abs(read.weight), v);
  if (read.kind === "line" && read.equation)
    return scale(1 / Math.hypot(read.equation[0], read.equation[1]), v);
  return undefined;
}

const READ_OUTS = [
  "position",
  "centre",
  "squaredRadius",
  "weight",
  "equation",
  "points",
  "direction",
] as const;
const numbers = (x: unknown): number[] => [x].flat(2) as number[];

/** Reads a display text of section 11 back as a value. */
function readDisplay(text: string, bladeOf: (name: string) => Value): Value {
  const terms = text.replace(/ - /g, " + -").split(" + ");
  return add(
    ...terms.map((term) => {
      const match = /^(-?)((?:\d+\.?\d*|\.\d+)(?:E-?\d+)?)?(.*)$/.exec(term);
      if (!match) throw new Error(`unreadable term ${term}`);
      const [, sign, number, name] = match;
      const factor =
        (sign ? -1 : 1) * (number === undefined ? 1 : Number(number));
      return name === "" ? scalar(factor) : scale(factor, bladeOf(name));
    }),
  );
}

const nullBlade = (name: string): Value => {
  const entry = CGA2_NULL_FRAME.find((frame) => frame.blade === name);
  if (!entry) throw new Error(`no null-frame blade ${name}`);
  return value(entry.value);
};

describe("CGA(2) reference fixtures, convention version 1", () => {
  it("shares the canonical basis order with ganja.js", () => {
    expect(Cga2.describe().basis).toEqual(["1", ...CGA2_BASIS.slice(1)]);
  });

  it("computes every operation fixture with the products of ganja.js", () => {
    expect(CGA2_OPERATION_FIXTURES.map((f) => f.id).sort()).toEqual(
      Object.keys(OPERATIONS).sort(),
    );
    for (const fixture of CGA2_OPERATION_FIXTURES) {
      expectClose(
        coefficientsOf(OPERATIONS[fixture.id]()),
        fixture.expected,
        fixture.id,
      );
    }
  });

  it("builds the null frame from n0, e1, e2 and ninf by outer products", () => {
    const factors: Record<string, Value> = { n0, e1, e2, ninf };
    for (const { blade: text, value: expected } of CGA2_NULL_FRAME) {
      const names =
        text === "e"
          ? []
          : text
              .split("^")
              .flatMap((part) => (part === "e12" ? ["e1", "e2"] : [part]));
      const built = names.reduce<Value>(
        (acc, name) => wedge(acc, factors[name]),
        scalar(1),
      );
      expectClose(coefficientsOf(built), expected, text);
    }
  });

  it("computes every interpretation value with the products of ganja.js", () => {
    expect(CGA2_INTERPRETATION_FIXTURES.map((f) => f.id).sort()).toEqual(
      Object.keys(INTERPRETATIONS).sort(),
    );
    for (const fixture of CGA2_INTERPRETATION_FIXTURES) {
      expectClose(
        coefficientsOf(INTERPRETATIONS[fixture.id]()),
        fixture.value,
        fixture.id,
      );
    }
  });

  it("classifies and reads every interpretation fixture by the rules of section 10", () => {
    for (const fixture of CGA2_INTERPRETATION_FIXTURES) {
      const v = INTERPRETATIONS[fixture.id]();
      const read = classify(v);
      // Section 10.3: a read-out divides by a weight found by cancellation
      // between coefficients as large as the value's largest one, and a
      // squared radius cancels terms of the size of its square.
      const widen = Math.max(1, largest(fixture.value));
      expect(read.kind, fixture.id).toBe(fixture.kind);
      expect(read.form, fixture.id).toBe(fixture.form);
      for (const key of READ_OUTS) {
        expect(read[key] === undefined, `${fixture.id}.${key}`).toBe(
          fixture[key] === undefined,
        );
        if (read[key] !== undefined && fixture[key] !== undefined) {
          const bound = key === "squaredRadius" ? widen * widen : widen;
          expectClose(
            numbers(read[key]),
            numbers(fixture[key]),
            `${fixture.id}.${key}`,
            bound,
          );
        }
      }
      const unit = normalize(v, read);
      expect(unit === undefined, `${fixture.id}.normalized`).toBe(
        fixture.normalized === undefined,
      );
      if (unit && fixture.normalized) {
        expectClose(
          coefficientsOf(unit),
          fixture.normalized,
          `${fixture.id}.normalized`,
          widen,
        );
      }
    }
  });

  it("covers every entity and versor kind of section 10.2", () => {
    expect(new Set(CGA2_INTERPRETATION_FIXTURES.map((f) => f.kind)).size).toBe(
      21,
    );
  });

  it("reads every display text back as the value of its source", () => {
    expect(CGA2_DISPLAY_FIXTURES.map((f) => f.source).sort()).toEqual(
      Object.keys(DISPLAYS).sort(),
    );
    for (const fixture of CGA2_DISPLAY_FIXTURES) {
      expectClose(
        coefficientsOf(DISPLAYS[fixture.source]()),
        fixture.value,
        fixture.source,
      );
      const diagonal = readDisplay(fixture.diagonal, (name) =>
        blade(name as BladeName),
      );
      expectClose(
        coefficientsOf(diagonal),
        fixture.value,
        `${fixture.source}, diagonal`,
      );
      expectClose(
        coefficientsOf(readDisplay(fixture.null, nullBlade)),
        fixture.value,
        `${fixture.source}, null`,
      );
      expect(fixture.null, fixture.source).not.toMatch(/e\d*[34]/);
      expect(fixture.diagonal, fixture.source).not.toMatch(/n0|ninf/);
    }
  });
});
