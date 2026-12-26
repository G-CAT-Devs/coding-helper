# Releasing @g-cat/coding-helper

1. Use a clean checkout and run `npm ci`, `npm test` and `npm pack --dry-run`. Verify that the archive contains both the compiled entry point and the bundled marketplace.
2. Run `npm pack` and install the tarball into an empty prefix. Verify both bin aliases, version, help, first run and returning dashboard in temporary profiles.
3. Exercise 120×40, 80×24 and 54×20 terminals on Windows, macOS and Linux. Check English, native Persian, compatibility Persian, resize, filtering, interrupted input, masking and no-color mode.
4. Verify the default plan, catalogue and each inference protocol using a temporary credential. Launch each supported client in a disposable profile for an actual request. Do not mark the release verified while a protocol fails.
5. Check configuration rollback, MCP removal, Claude marketplace registration and plugin lifecycle. Confirm the local marketplace still works after removing the temporary npm execution cache.
6. Confirm npm trusts the GitHub Actions workflow `release.yml` for this repository. Update the version and lockfile together. The release workflow uses OIDC to publish public packages with provenance on v* tags. Create a release tag only when authorized to publish.
