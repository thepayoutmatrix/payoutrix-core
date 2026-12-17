# Rule presets: provenance policy

Prop firms change rules without asking anyone. A preset dataset is only
useful if a trader (or another tool consuming it) can tell **where each
figure came from and when it was last checked**.

Every preset in `data/` therefore carries:

- `sourceUrl` — the firm's own rules/FAQ page the figures were read from.
  Screenshots, affiliate blogs and chat hearsay do not count.
- `lastVerified` — the date a maintainer last re-read that source.
- `unverifiedFields` — figures that could not be pinned to the source.
  They are stored as `null`, never guessed or rounded into place.

When a firm changes a rule, the preset is updated in a pull request that
links the new source text, and `lastVerified` moves. The git history is the
audit trail of what the rules were and when they changed.

Consumers of the dataset should surface the source and verification date to
their users and remind them to confirm against their own account terms.
