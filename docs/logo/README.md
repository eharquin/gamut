# GAMUT logo sources

The logo is itself a GAMUT graph (PGA 2D). The header draws it from the same geometry
(`src/presentation/logoGeometry.ts`: keep it in step with the graphs), so that a long press
can close its G before the graph opens.

- `GAMUT_poids.gamut.json` / `GAMUT-DARK_poids.gamut.json`: the logo, light and dark.
  The G is one rational quadratic Bézier with a negative weight; each leg of the A is a rational
  quadratic with the weight cos(φ), a circular arc; M, U and T are polylines.
  Each graph opens on a title and explains itself in comments; its variables have readable names
  (`G_opening`, `G_weight`, `A_leg_angle`, …). It is interactive: the centre and the corner of the
  G's ellipse, the apex and the feet of the A, and the vertices of M, U and T can be dragged, and
  `G_opening`, `A_leg_angle`, `A_dot_size` and `mid_height` have their sliders on the canvas.
  Copies ship in `src/assets/logo/gamut-logo-{light,dark}.gamut.json`: a long press on the header
  logo closes its G (`G_opening` from 0.7 to tau) and then opens the one of the current theme.
  The header draws M, U and T in their own tone (`--logo-mut`); the graphs draw the whole logo in
  one ink, with M, U and T at half opacity.
- `GAMUT_spirale.gamut.json` / `GAMUT-DARK_spirale.gamut.json`: the former logo, whose G is a
  spiral, kept for reference.
