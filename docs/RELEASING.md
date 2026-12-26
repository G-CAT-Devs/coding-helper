# Releasing `@g-cat/coding-helper`

## One-time setup

1. Create the npm organization **`g-cat`** (npmjs.com → Add Organization)
   and add the maintainers. The package name in `package.json` already
   targets that scope; if the scope name differs, change `name` there and
   in the README install commands.
2. Create an npm **automation** access token and store it as the
   `NPM_TOKEN` secret in `G-CAT-Devs/coding-helper` (Settings → Secrets →
   Actions). Never commit the token.
3. Make the GitHub repo public before the first publish (the package is
   for end users; `publishConfig.access` is already `public`).

## Release

```bash
npm test
npm version patch        # or minor / major — creates a v* tag
git push --follow-tags
```

The `release` workflow publishes to npm with provenance on `v*` tags.
Manual fallback: `npm publish --access public` from a clean checkout.

## Pre-publish checklist

- [ ] `gcat-helper doctor` green against production with a real key
- [ ] Wizard run end-to-end (FA + EN) on macOS, Linux, Windows
- [ ] Claude Code, Codex, OpenCode each complete a real request via G-CAT
- [ ] Default plan matches the live endpoint (`current` until the
      ai→api cutover, then flip — see ROUTING.md)
