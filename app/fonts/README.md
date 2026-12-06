# CinemaGuesser fonts

| Family | Role | Weights | Source |
| --- | --- | --- | --- |
| Manrope | Headings, buttons, scores | 400–800 variable | [Google Fonts](https://github.com/google/fonts/tree/main/ofl/manrope) |
| Inter | Body text, labels, captions | 400–600 variable | [Google Fonts](https://github.com/google/fonts/tree/main/ofl/inter) |
| IBM Plex Mono | Timecodes, runtimes, time differences | 400 and 500 | [IBM Plex Mono 2.5.0](https://www.npmjs.com/package/@ibm/plex-mono/v/2.5.0) |

Manrope and Inter are local WOFF2 subsets that retain Latin and Cyrillic. Inter is fixed at text optical size 14. The IBM files are the complete upstream WOFF2 builds. Each family directory includes its SIL Open Font License.

The root layout preloads the files from the app origin via `next/font/local`. With `font-display: optional`, a late font cannot replace text that has already painted in the fallback. Manrope and Inter use metric adjusted fallback faces.
