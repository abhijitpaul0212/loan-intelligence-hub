# Loan Intelligence Hub

A static, browser-based loan planning suite designed to be deployed to GitHub Pages and embedded in Google Sites.

## Included tools
- Standard monthly reducing-balance loan calculator.
- Daily OD-linked loan simulator (daily accrual on principal net of eligible OD balance).
- OD + fixed tranche sweep planner with a protected minimum OD buffer.
- Strategy comparator using the same underlying engines.

## Important calculation boundaries
This is a transparent planning model, not a bank-certified replication. The OD engine uses daily accrual and an actual/actual or actual/365 denominator. Deposits are credited on the selected calendar day; monthly EMI and tranche events are processed on the selected EMI day. The first EMI is one month after the start date. The model does not currently implement lender-specific transaction value dates, rate reset calendars, partial disbursement tranches, fees, taxes, sweep charges, interest-offset caps, or lender-specific rounding/payment waterfalls. Configure those only after verifying the lender's product rules and statement behaviour.

The standard loan engine is a monthly reducing-balance model. The OD engine's daily model is intentionally separate and treats the entered EMI as fixed; if it is insufficient, the simulator stops with an error rather than silently inventing a minimum principal repayment. The OD engine can run beyond the original tenure (up to its 100-year safety limit) if the entered EMI implies a longer payoff. In the comparator, the standard-loan baseline uses the formula-derived EMI; OD and tranche comparisons use the entered EMI if supplied. For a precise apples-to-apples comparison, set the EMI field to 0 so each engine derives its EMI from the same initial principal, rate and tenure.

## Run locally
Requires a modern browser and Node.js 18+ for tests.

```bash
npm test
python3 -m http.server 8000
```
Open http://localhost:8000.

## Deploy to GitHub Pages
1. Create a GitHub repository and upload the contents of this folder to its root.
2. In GitHub, open **Settings → Pages**.
3. Under Build and deployment, select **Deploy from a branch**.
4. Select `main` and `/ (root)`, then Save.
5. Wait for GitHub Pages to publish the URL, typically `https://YOUR-USERNAME.github.io/YOUR-REPOSITORY/`.

## Embed in Google Sites
1. Open the Google Site in edit mode.
2. Select **Insert → Embed → By URL**.
3. Paste the published GitHub Pages URL.
4. Resize the embed area to the required width and height.
5. Publish the Google Site.

Google Sites is the parent page/embedding layer; it does not host a multi-file JavaScript application as a native executable project. The app must be deployed to a static host first.

## Data and privacy
The application has no server, analytics, account system or remote database. Calculations run in the browser. Each tool can save its own inputs in browser local storage or export/restore a versioned JSON file. A fresh browser load starts with blank inputs; saved browser sessions are restored only when the user explicitly selects Save session / restores from a file. Do not enter sensitive personal or bank credentials.

## Tests
Run `npm test`. The built-in test suite covers the EMI reference, zero-interest amortisation, standard payoff, shared comparator EMI, start-month EMI and start-date OD deposits, OD interest reduction, monthly deposit ledger reconciliation and tranche buffer behaviour.


## Current release scope

This release is a functional front-end prototype with separate calculation modules, input validation, CSV export, print-to-PDF, hash-based navigation and eight automated engine tests. It does not yet include login, server-side storage, custom ROI reset schedules, CLP/disbursement tranches, lender-specific BOI/SBI profiles, prepayment charges, or bank-statement reconciliation. Do not interpret the example output as a BOI quotation or a guaranteed repayment schedule.
# loan-intelligence-hub


## Session files
Each tool saves independently. JSON exports use `<tool_name>_<timestamp>.json` and contain a tool identifier, schema version, save timestamp and that tool's input values. CSV exports are available for all three schedule tools and the strategy comparison summary. PDF export uses the device/browser print dialog.
