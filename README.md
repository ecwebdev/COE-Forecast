# SG COE Pulse

A static, scroll-based site that tracks Singapore Certificate of Entitlement (COE) premiums for Categories A to E, with a next-round forecast and an honest backtest of how well that forecast would have done.

Live site: add your GitHub Pages link here
Code: add your repository link here

## What it shows

1. **Overview**: latest premium, round-on-round change and bid-to-quota ratio for each category
2. **Categories**: premium, quota, bids and success rate for a chosen category
3. **Trajectory**: interactive history of every bidding round since January 2010
4. **Quota**: supply and demand by quota period (Nov to Jan, Feb to Apr, May to Jul, Aug to Oct)
5. **Forecast**: next-round estimate and likely range per category, with a backtest against "same as last round"
6. **Archive**: searchable table of all rounds, with the source CSV for download
7. **About and limits**: data source, method and what the forecast cannot capture

## Data

COE bidding results come from the Land Transport Authority dataset on data.gov.sg, downloaded by `update-data.ps1` into `data/coe_results.csv`.

Contains information from COE Bidding Results / Prices accessed from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0. Check the dataset page for the current licence wording.

The site does not use PQP, exact bidding dates or any other figure that is not in this dataset. Bidding was suspended from April to June 2020, so those months are missing.

## Method

- **Damped trend**: last premium plus 20% of the latest change
- **Bid-to-quota pressure**: last premium adjusted by how far the latest bid-to-quota ratio is from its recent average. Settings are chosen on rounds before 2024 only.
- **Baseline**: "same as last round"
- **Model choice and testing**: both models are scored on rounds before 2024 to choose between them, then evaluated on 2024 onwards. Each forecast uses only earlier rounds.
- **Likely range**: the 80th percentile of the previous 24 absolute errors. The range check shows how often actual premiums really landed inside it.

The backtest result is shown on the site as it is, including categories where the models do not beat the baseline.

## Run it locally

The site loads a CSV file, so it must be served over HTTP. Opening `index.html` by double-clicking will not work.

1. Open this folder in VS Code and install the Live Server extension.
2. Right-click `index.html` and choose **Open with Live Server**.

## Update the data

Manually, from a terminal in this folder:

```
powershell -ExecutionPolicy Bypass -File .\update-data.ps1
```

Automatically: `.github/workflows/update-data.yml` runs the same script every day on GitHub and commits `data/coe_results.csv` only when it has changed.

## Deploy

1. Push this folder to a GitHub repository.
2. In **Settings > Pages**, choose **Deploy from a branch**, branch `main`, folder `/ (root)`.
3. In **Settings > Actions > General**, make sure workflow permissions allow read and write access.

## Optional 3D scene

Paste a published Spline `.splinecode` URL into `SPLINE_SCENE_URL` in `js/config.js`. On phones, and when reduced motion is on, the site shows a static graphic instead and does not load the 3D runtime.

## Project structure

- `index.html`: the seven sections
- `styles/main.css`: layout, mobile rules and reduced-motion rules
- `js/config.js`: data path, categories and Spline URL
- `js/csvLoader.js`: parses the CSV and builds rounds, categories and quota periods
- `js/charts.js`: renders sections 1 to 4 and 6
- `js/forecast.js`: forecasts, backtest and range check for section 5
- `js/scrollMotion.js`: GSAP ScrollTrigger animation and fallbacks
- `js/splineEmbed.js`: optional Spline scene and its fallbacks
- `js/main.js`: starts everything
- `update-data.ps1`: downloads the official results
- `data/coe_results.csv`: the data

## Limits

Simple models on past prices cannot anticipate policy changes, quota changes, category redefinitions or economic shocks. This is an educational project and not financial or vehicle-purchasing advice.
