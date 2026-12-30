# California AI and Jobs Monitor

**Live dashboard:** https://www.complexitygroup.org/dashboard-california-ai-jobs/

## Overview

This dashboard follows two things, statewide and in 14 workforce regions: unemployment claims from the jobs most exposed to AI, and jobs held by 22 to 24 year olds in the industries where exposure is highest. It is meant to help local businesses, nonprofits, and government agencies plan.

It describes what has happened. It does not forecast, and nothing in it shows that AI caused a change.

## Files

| File | Contents |
|---|---|
| `index.html`, `app.js`, `styles.css` | The dashboard page. No outside libraries. The Newsreader and Manrope typefaces are built in ([SIL Open Font License 1.1](https://openfontlicense.org)). |
| `data/` | The four tables that the page reads |
| `scripts/build_data.py` | Downloads the claims file and builds the four tables |
| `scripts/regions.py` | Which counties make up each region |
| `source/` | The California counts of employment by age that were extracted from the Census Bureau's files, and their version |
| `team/` | Images of the development team |
| `CITATION.cff` | Citation details |
| `LICENSE` | GNU General Public License v3.0 |

To see the page on your computer, run `python3 -m http.server` in this folder and open http://localhost:8000. A link can open the page on one region, for example `?region=East%20Bay`.

## Updating the data

The claims tracker is updated once a month and the Census files once a quarter.

```
pip install pandas numpy openpyxl
python3 scripts/build_data.py                # new claims
python3 scripts/build_data.py --employment   # new claims and new employment data
```

The headline, the figures, and the charts follow the data. The notes at the bottom of the page are fixed text, so check that they are still true, above all which regions have too few young workers to report.

## How the figures are calculated

- **High and low exposure.** The claims tracker ranks occupations by exposure to AI. High and low are its top and bottom 25%. It uses two measures: potential exposure (tasks AI could speed up) and observed use (tasks people use Claude for).
- **Claims.** Three-month totals, compared with the same months a year earlier or with the same months of 2019. March 2020 to January 2022 is left out.
- **Usual range.** For each region, 1.645 times the root mean square of past yearly changes in the ratio of high-exposure to low-exposure claims. About 90% of changes would fall inside it if they were normally distributed around zero.
- **Employment.** Four-quarter averages of beginning-of-quarter employment for ages 22 to 24 and 45 to 54. High-exposure industries are information (NAICS 51), finance and insurance (52), and professional, scientific, and technical services (54). Counties where a figure is missing in any quarter are left out of that industry and age group. Regions with fewer than 500 young workers in these industries are not reported.
- **Regions.** The county list in Table B1 of the claims tracker's technical appendix.

## Sources

- California Policy Lab and California Employment Development Department, [California AI-Unemployment Tracker](https://capolicylab.org/california-ai-unemployment-tracker/)
- US Census Bureau, [Quarterly Workforce Indicators](https://lehd.ces.census.gov/data/)

## Dashboard Development Team

**Principal Investigator:** [Dr. Garry Sotnik](https://www.linkedin.com/in/garry-sotnik/)

**AI Model:** [Opus 5.6](https://www.anthropic.com/) (Claude, made by Anthropic)

## How to cite

> Complexity Group. (2026). *California AI and Jobs Monitor* [Interactive dashboard]. https://www.complexitygroup.org/dashboard-california-ai-jobs/

## Research methods disclosure

During the preparation of this page, Complexity Group used Claude (Claude Opus 5.6, Anthropic) to assist with choosing and processing the data, designing the page layout and charts, writing the code, and drafting the explanatory text. After using this tool, Complexity Group reviewed, edited, and validated all code and outputs and takes full responsibility for the final product.

## License

GNU General Public License v3.0 only (SPDX: `GPL-3.0-only`). See `LICENSE`. The license does not cover the source data, the team photo, the Claude logo (a trademark of Anthropic) or the built-in typefaces, which remain under their own terms.
