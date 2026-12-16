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

## Automated regression checks

Run the schema-core unit tests with Node.js. They do not need external packages:

~~~bash
node --test tests/schema-core.test.cjs
~~~

Run the browser regression suite before submitting editor changes. It uses Playwright and a local static server:

1. Install Playwright and Chromium using the commands in the README.
2. Run the schema-core tests using the command above.
3. Run the browser regression test: `NODE_PATH="$(npm root -g)" node --test tests/editor.e2e.test.cjs` on Linux/macOS, or set `$env:NODE_PATH = npm root -g` first on PowerShell.
4. Review the generated screenshots and WebM recording in the artifacts directory.
5. Perform focused manual checks for interactions not covered by automation, including drag/drop, keyboard shortcuts, field editing, and responsive/mobile layout.
6. Use only synthetic schemas in tests, screenshots, and share links.

## Pull request checklist

- [ ] The change and affected editor flows are described.
- [ ] Relevant manual regression checks have been completed.
- [ ] Browser compatibility and responsive behavior have been considered.
- [ ] Documentation is updated when behavior changes.
- [ ] No private schemas, credentials, or user data are included.
