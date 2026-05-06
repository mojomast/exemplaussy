# Exempla — Worked-Example Fading Planner

Exempla is a local-first browser web app for planning study sessions with the right amount of guidance. It turns worked-example fading, completion problems, cognitive load warnings, and expertise-reversal checks into a deterministic practice recipe.

## What it does

- Classifies the learner as `novice`, `transition`, `independent`, or `transfer-ready` from recent success, hint demand, error patterns, confidence, independent success, and self-explanation quality.
- Prescribes a fading rung: worked example, completion problem, near-transfer, independent, or far-transfer.
- Shows how many solution steps should be revealed or masked.
- Flags under-guidance, overload, illusion of understanding, transfer fragility, and expertise reversal.
- Generates a teacher/parent-friendly card plus exportable JSON and Markdown.
- Stores the latest plan in localStorage only.

## Install

```bash
npm install
```

## Use locally

```bash
npm run dev
```

Open the local Vite URL, adjust the deck and metrics, and generate a session plan. Use the fixture buttons to see a novice/high-load case or an advanced/expertise-reversal case.

## Verification commands

```bash
npm run check
npm test
npm run build
```

## Safety and education disclaimer

Exempla is a planning aid, not a diagnostic tool, medical/psychological advice, an automatic grader, or a replacement for teachers and tutors. It does not generate authoritative math solutions; it helps decide how much of a user-provided solution-step template should be visible. Avoid using it for high-stakes decisions without qualified human judgment. Student records remain local by default.
