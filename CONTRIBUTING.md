# Contributing

Thanks for helping funded traders not breach accounts over arithmetic.

## Ground rules

- **No guessed numbers.** A rule preset is only merged with an official
  source URL (the firm's own rules/FAQ page) and the date you verified it.
  If a figure cannot be pinned to a source, leave it `null` and list it
  under `unverifiedFields`.
- **Every calculation ships with a hand-computed test.** Show the arithmetic
  in a comment the way `test/core.test.js` does. If you cannot compute the
  expected value by hand, the function is not ready.
- **No broker credentials, no order placement, no signals.** This project
  does rule arithmetic from numbers the trader supplies. Features that need
  account access or promise outcomes will be declined.
- Keep the core zero-dependency and browser-safe.

## Adding a firm preset

1. Copy `data/presets.example.json` and fill it from the firm's official
   pages only.
2. Set `sourceUrl` and `lastVerified` (YYYY-MM-DD) for the programme.
3. Add a test that runs the preset through `payoutReadiness` or
   `distanceToBreach` with a worked example.
4. Open a pull request describing what changed and linking the source.

## Development

```bash
npm test          # node:test suite, no install needed
npm run example   # worked end-to-end example
```

Node 18+ is the only requirement.
