# Colour contrast audit (WCAG 2.1 AA)

All colour lives in semantic tokens in `apps/web/src/index.css`. No hardcoded hex exists in `apps/web/src`.
Ratios below are computed with the WCAG relative-luminance formula (`%TEMP%\opencode\contrast2.cjs`).

AA minimums used: **4.5:1** for normal text, **3:1** for non-text markers and UI boundaries.

## Light theme (`.pub`)

| Pair | Ratio | Result |
| --- | ---: | --- |
| ink-900 `#1A1712` on paper `#F4EFE3` | 15.57 | AA, AAA |
| ink-900 on surface `#FBF8F1` | 16.85 | AA, AAA |
| ink-900 on sunk `#E9E2D1` | 13.84 | AA, AAA |
| ink-700 `#3B3429` on paper | 10.71 | AA, AAA |
| ink-700 on surface | 11.58 | AA, AAA |
| ink-700 on sunk | 9.52 | AA, AAA |
| ink-600 `#554C3E` on paper | 7.35 | AA, AAA |
| ink-600 on surface | 7.95 | AA, AAA |
| ink-600 on sunk | 6.53 | AA |
| ink-500 `#685E4F` on paper | 5.54 | AA |
| ink-500 on surface | 5.99 | AA |
| ink-500 on sunk | 4.92 | AA |
| ink-400 `#7A6F5E` placeholder on surface | 4.64 | AA |
| flame `#A83718` text on paper | 5.68 | AA |
| flame text on surface | 6.14 | AA |
| flame-hover `#8E2C12` on paper | 7.27 | AA |
| flame-ink `#FFF8EE` on flame button | 6.18 | AA |
| flame-ink on flame-hover button | 7.90 | AA |
| error `#A12634` on paper | 6.44 | AA |
| error on error-bg `#F7E3E1` | 5.99 | AA |
| ink-900 label on rest district `#E2DAC9` | 12.85 | AA, AAA |
| map-fest-label `#FBF8F1` on tinted district `#57503F` | 6.97 | AA |
| ink-900 at 0.72 opacity (dimmed label, drill-down) on paper | 6.66 | AA |
| flame dot on rest district `#E2DAC9` | 4.68 | AA (3:1 non-text) |
| flame marker on paper | 5.68 | AA (3:1 non-text) |

## Dark theme (`html[data-theme='dark'] .pub`)

| Pair | Ratio | Result |
| --- | ---: | --- |
| ink-900 `#F2EBDC` on paper `#14110D` | 15.86 | AA, AAA |
| ink-900 on surface `#1C1813` | 14.87 | AA, AAA |
| ink-900 on sunk `#27221B` | 13.29 | AA, AAA |
| ink-700 `#DAD1BE` on paper | 12.41 | AA, AAA |
| ink-700 on surface | 11.64 | AA, AAA |
| ink-700 on sunk | 10.40 | AA, AAA |
| ink-600 `#C3B8A3` on paper | 9.60 | AA, AAA |
| ink-600 on surface | 9.00 | AA, AAA |
| ink-600 on sunk | 8.04 | AA |
| ink-500 `#A99E88` on paper | 7.11 | AA |
| ink-500 on surface | 6.67 | AA |
| ink-500 on sunk | 5.96 | AA |
| ink-400 `#938873` placeholder on surface | 5.05 | AA |
| flame `#FF8A5C` text on paper | 8.10 | AA, AAA |
| flame text on surface | 7.60 | AA, AAA |
| flame-hover `#FF9F79` on paper | 9.40 | AA, AAA |
| flame-ink `#1E120B` on flame button | 7.89 | AA |
| flame-ink on flame-hover button | 9.15 | AA |
| error `#FF9DA8` on paper | 9.54 | AA |
| error on error-bg `#3A1F22` | 7.61 | AA |
| ink-900 label on rest district `#2C2720` | 12.48 | AA, AAA |
| map-fest-label `#F2EBDC` on tinted district `#6B6150` | 5.13 | AA |
| ink-900 at 0.72 opacity (dimmed label, drill-down) on paper | 8.53 | AA, AAA |
| flame dot on rest district `#2C2720` | 6.38 | AA (3:1 non-text) |
| flame marker on paper | 8.10 | AA (3:1 non-text) |

## Deliberately unused pairs

The 3D map uses one label colour per surface: ink-900 on rest districts and
map-fest-label with a map-fest-halo text shadow on tinted districts. The
crossed combinations are therefore never rendered:

| Unused pair | Light | Dark |
| --- | ---: | ---: |
| paper label on rest district | 1.21 | 1.27 |
| ink-900 on tinted district | 2.23 | 3.09 |

Both are avoided in `KeralaMap3D.tsx` (`.kmap-label` vs `.kmap-label--tinted`).

## Notes

- Hairlines (`--c-rule`) are separators, not text carriers; text never sits on rule alone.
- Focus rings and input borders use ink-900 against paper or surface (15.57+).
- Leaflet tiles are third-party imagery; dark mode applies a CSS filter to the tile pane only, and every map label is an HTML overlay using the tokens above.
