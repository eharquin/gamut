# Algebra Definition Requirements

**Status:** Draft for review
**Date:** 2026-07-28
**Amended:** 2026-12-09, ALG-034 and ALG-036 given Milestone commitment;
ALG-034 takes from ALG-035 the mixing of non-conflicting symbols; ALG-037
and ALG-038 added for CGA(2) and display frames (#496)
**License:** MIT

## 1. Purpose

This document defines the contract that every algebra definition shall satisfy.
Definitions may be parameterized families such as VGA(n), or fixed research
models such as a two-dimensional CCGA or ACGA.

## 2. Identity and configuration

- **ALG-001:** Every definition shall have a stable identifier and a positive
  `definitionVersion`.
- **ALG-002:** Algebra conventions shall have an independently evolving
  `conventionVersion`.
- **ALG-003:** A definition shall declare whether it is fixed or parameterized
  and shall validate all parameters before constructing an engine.
- **ALG-004:** Documents shall identify the definition, its parameters, and the
  applicable definition and convention versions.
- **ALG-005:** Loading a document whose definition or version is unavailable
  shall preserve its source and produce a structured diagnostic; it shall not
  silently substitute another algebra.
- **ALG-023:** `algebraId` shall be a lowercase reverse-DNS identifier such as
  `org.multivector.vga`; it identifies a semantic definition, not a package,
  backend, display name, or configured instance. It shall never be reused for
  incompatible semantics.
- **ALG-024:** A definition shall publish a JSON-compatible parameter schema,
  defaults, canonicalization rules, and supported configurations. Fixed
  definitions use an empty parameter object. Unknown parameters are invalid.
- **ALG-025:** `definitionVersion` versions the parameter schema and operation
  semantics; `conventionVersion` versions scientific choices and numerical
  conventions. Backends and interpretations are versioned independently and
  are not part of `algebraId`.

An algebra's scientific family is descriptive metadata, not a closed dispatch
enum. The application shall not assume that every definition belongs to VGA,
PGA, or CGA.

## 3. Dimensions, signature, and basis

- **ALG-006:** A definition shall distinguish geometric dimension, generator
  count, and visualization capability.
- **ALG-007:** It shall declare its metric signature, canonical basis order,
  full canonical-basis Gram matrix, source-level blade names, display aliases,
  and named constants.
- **ALG-008:** Algebraic support for a configuration shall not require a
  visualizer for its geometric dimension.
- **ALG-009:** Derived embedding dimensions shall remain internal unless an
  explicitly scoped feature exposes them.
- **ALG-026:** `geometricDimension` is the dimension of the modeled geometry;
  `generatorCount` is the number of generating vectors; `signature` is the
  ordered triple `(positive, negative, null)` whose sum equals generator count.
  None may be inferred from another except through a definition's validated
  parameter mapping.
- **ALG-027:** A definition may model a low-dimensional geometry with many
  generators. Common UI shall query declared capabilities and geometric
  dimension and shall not derive controls from signature or coefficient count.

CCGA and ACGA motivate this separation: both model 2D geometry while using much
larger algebraic spaces than VGA(2).

## 4. Values and operations

- **ALG-010:** Backend values shall be converted to GAMUT-owned values
  before crossing the engine boundary.
- **ALG-011:** A definition shall advertise supported operations and semantic
  extensions explicitly.
- **ALG-012:** Unsupported operations shall produce capability diagnostics.
- **ALG-013:** Definition-specific norms, dualities, exponentials, embeddings,
  and tolerances shall be documented and independently tested.
- **ALG-014:** Dense allocation of all coefficients shall not be required for
  scalar or sparse values.

The definition contract separates mandatory core capabilities from optional
ones. Every constructed engine shall provide owned finite scalar and
multivector values, zero and one, canonical basis metadata, equality under the
active convention, addition, subtraction, scalar multiplication, geometric
product, unary sign, canonical inspection/serialization, and grade and
coefficient access. Parsing, lists, dependency analysis, and rendering are
application capabilities and are not implemented by an engine.

- **ALG-028:** Optional capabilities—including inverse and division, outer and
  regressive products, contractions, duality, reverse, norms, transcendental
  functions, constructors, named constants, embeddings, and geometric
  interpretation—shall each have a stable capability identifier and declared
  configuration support.
- **ALG-029:** Language registration shall expose syntax only when its required
  capability is present, or produce the same structured capability diagnostic
  at evaluation time; common UI shall render capability descriptors rather than
  branch on `algebraId`.
- **ALG-030:** Capability results and failures shall use owned values and common
  diagnostic categories. Backend-specific exceptions and sentinel values shall
  not cross the engine boundary.
- **ALG-031:** Owned values shall provide at least IEEE 754 binary64 precision.
  Required precision is part of the versioned convention, never an accidental
  backend default. Numerical tolerances are GAMUT-owned and shall be
  magnitude-relative where floating-point noise scales with value magnitude.
  Definitions shall document the absolute floor, relative term, comparison
  formula, and operations to which each tolerance applies, as required by
  ALG-013.
- **ALG-032:** A definition shall register every source-level basis vector,
  compact generator index, blade alias, and named constant that it exposes.
  Registration includes the stable symbol, owned value or construction rule,
  supported configurations, and capability identifier. The common parser shall
  resolve this registry and shall not assume VGA basis names. Registered symbols
  are reserved against document declarations.
- **ALG-033:** Every configuration shall declare one canonical computational
  basis and its complete symmetric Gram matrix. The signature is the inertia of
  that bilinear form and remains invariant under a valid change of basis. Engine
  storage, coefficient access, equality, and canonical owned-value serialization
  shall use the canonical basis independently of source notation.

ALG-034 and ALG-036 have **Milestone** commitment and are first applied by the
[CGA 2D Foundation milestone](../milestones/cga-2d-foundation.md), for derived
constants and display frames. ALG-035 keeps **Planned** commitment until a
milestone introduces basis profiles that give one source symbol two meanings;
the mixing of symbols whose meanings do not conflict belongs to ALG-034:

- **ALG-034:** A definition may register stable source basis frames. Each frame
  shall declare its identifier, symbols, and linear map into the canonical
  basis. A frame advertised as complete shall contain an invertible map;
  individual derived aliases may form a partial frame. Map coefficients, basis
  orientation, and normalization factors are versioned conventions. Symbols of
  registered frames and aliases whose meanings do not conflict shall be
  available simultaneously and may be mixed in one expression, as
  `n0 + 2e1 + 2.5ninf`.
- **ALG-035:** If two profiles assign different values to the same source
  symbol, the definition shall expose a validated `basisProfileId` parameter
  and the document shall select one profile explicitly. Profile changes preserve source and item
  identities, then deterministically reevaluate without rewriting notation.
- **ALG-036:** Resolving a registered basis symbol shall construct its canonical
  owned value before algebra operations begin. Changing the source or display
  frame shall not change that value. Source text preserves the notation entered
  by the user; inspection may show canonical coordinates, coordinates in a
  selected registered frame, or source notation without changing evaluation.

A null basis is therefore not a different metric merely because its Gram matrix
is off-diagonal. For example, the CGA definition exposes the diagonal
generators `e1` to `e4` and the derived null constants `n0` and `ninf`
simultaneously, with their linear combinations, signs, scales, inner product,
and orientation fixed by the CGA convention version. The
[CGA requirements](cga.md) own those concrete formulas.

ALG-037 is **Core**; ALG-038 has **Milestone** commitment and is first applied
by the CGA 2D Foundation milestone:

- **ALG-037:** The canonical basis of every configuration (ALG-033) shall be
  orthogonal: its Gram matrix is diagonal, whatever the squares of its
  generators (+1, -1, or 0). A source blade name written `e` followed by
  generator indices shall denote only a blade of that basis. Any other named
  vector, such as a null vector of a conformal model, shall be a registered
  named constant (ALG-032), never a generator index or a segment of a compound
  blade name, and shall be combined with operators: `n0 ^ e1`, not `n0e1`.
  This follows
  the common notation of the literature and libraries, where a juxtaposed
  blade name is unambiguous only in an orthogonal basis.
- **ALG-038:** A definition may declare **display frames** in which values are
  written for reading. A display frame shall declare its identifier, label,
  vectors as linear combinations of the canonical generators, their order, and
  the source text of each of its blades. The frame shall be invertible; its
  blades are the outer products of its vectors in the declared order. The text
  of a blade shall be valid source of the algebra that evaluates to that
  blade, such as the outer product `n0^e1` of registered symbols or
  `n0^e12^ninf`, where the frame vectors `e1` and `e2` are generators. One
  frame is the definition's default; an algebra that declares one frame shows
  no choice.
  A display frame changes only the written form of a value: owned values,
  evaluation, canonical inspection (ALG-033), canonical documents, and scene
  links are unchanged, and the chosen frame is a reading preference of the
  user, not part of a document. A value written in a frame at full precision,
  the shortest decimal form that reads back as the same binary64 number, and
  read again as source shall evaluate to the same value up to the rounding of
  the frame conversion, within the fixture tolerance of the convention. Terms
  omitted as
  approximated in display shall be decided on the frame coordinates, not on
  the canonical ones. Frames are versioned with the convention that declares
  them. The orientation of the pseudoscalar is a convention, not a display
  frame.

Different definitions may use different conforming backends. A specialized
sparse engine or future Rust/Wasm backend shall not change document semantics.

## 5. Geometric interpretation

- **ALG-015:** Algebra definitions shall not own geometric classification,
  presentation names, appearance, or rendering; mathematical constructors and
  embeddings remain explicit definition capabilities under ALG-011 and
  ALG-018.
- **ALG-016:** An optional, separately versioned `GeometryInterpretation` may
  classify owned values and convert them to renderer-independent geometric
  entities.
- **ALG-017:** An algebra configuration shall remain evaluable and textually
  inspectable without a geometry interpretation or visualizer.
- **ALG-018:** Definition-specific constructors and named constants shall be
  registered as explicit capabilities, not hard-coded in the common parser.

Interpretation profiles form a separate internal contract:

- **INT-001:** Every interpretation shall declare a stable identifier, a
  positive `interpretationVersion`, and the algebra definitions and
  configurations with which it is compatible.
- **INT-002:** Multiple interpretations may target the same algebra definition;
  a document shall activate at most one interpretation at a time.
- **INT-003:** Classification identifiers and semantic entity types shall be
  stable and distinct from user-facing singular and plural names.
- **INT-004:** Changing a user-facing name shall not change evaluation,
  classification identifiers, semantic entity types, or rendering behavior.
- **INT-005:** Interpretation shall not emit SVG, DOM, React, camera, viewport,
  or appearance objects.
- **INT-006:** Entity kinds shall be extensible without branching on algebra or
  interpretation identifiers in shared UI or visualizer code.
- **INT-007:** An unsupported or non-visualized classification shall remain
  available for textual inspection and shall not become an algebraic failure.
- **INT-008:** Interpretation selection shall not silently rewrite source or
  substitute unavailable constructors or semantic types.
- **INT-009:** The interpretation boundary ends at semantic,
  renderer-independent entities and editable geometric degrees of freedom.
  Render-primitive adapters map entity kinds to primitives; visualizers lay out
  and draw primitives. Neither layer may infer algebraic meaning from
  coefficients or `algebraId`.
- **INT-010:** An entity kind shall declare the primitive-adapter capabilities
  it requires. Absence of an adapter is a visualization diagnostic, not an
  evaluation or interpretation failure.

The initial product may provide built-in interpretations as trusted TypeScript
modules behind this contract. User-authored declarative rules, custom
constructor nomenclature, imported interpretations, and interpretation editors
require a separate approved design.

## 6. Limits and conformance

- **ALG-019:** A definition shall declare resource limits relevant to generator
  count, coefficient growth, evaluation cost, and expensive operations.
- **ALG-020:** Every backend shall pass the common conformance tests for the
  capabilities it advertises.
- **ALG-021:** Fundamental operations shall use independent reference cases; a
  backend shall not be its own sole oracle.
- **ALG-022:** When multiple backends are declared conforming for the same
  definition and configuration, they shall produce results within the
  definition's versioned conventions and tolerances. This requirement does not
  require a milestone to deliver more than one backend.

This contract is an internal extension boundary between built-in components.
