# Contributing

Thanks for helping improve ERD Craft.

## Before you start

For a substantial feature or behavior change, open an issue first to discuss the expected user experience. For a focused bug fix, include the browser, steps to reproduce, and the expected result.

## Project constraints

ERD Craft is a browser-based editor built with static HTML, CSS, and JavaScript. It currently does not require an account or application backend.

- Keep the editor usable as a static site unless a backend change is explicitly proposed and discussed first.
- Avoid adding unnecessary build tooling or runtime dependencies.
- Preserve the privacy implications of local storage and share URLs. Shared URLs contain the schema data needed to recreate a diagram.
- Treat imported SQL and JSON as untrusted input.
- Do not include real database schemas, connection strings, credentials, or customer information in examples or screenshots.

## Manual regression checks

There is no automated test command currently defined. Before submitting a change, serve the static project locally when needed and verify the affected flows in a modern browser:

1. Create, rename, move, and delete tables and fields.
2. Add primary-key and foreign-key fields and create or remove relationships.
3. Import a safe sample schema and export SQL, JSON, and PNG.
4. Create a share URL and confirm that it restores the intended sample diagram.
5. Check undo/redo, search, and auto-save when those areas are affected.
6. Refresh the editor and confirm that saved local work behaves as expected.

## Pull request checklist

- [ ] The change and affected editor flows are described.
- [ ] Relevant manual regression checks have been completed.
- [ ] Browser compatibility and responsive behavior have been considered.
- [ ] Documentation is updated when behavior changes.
- [ ] No private schemas, credentials, or user data are included.
