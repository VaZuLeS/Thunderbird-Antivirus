# Contributing to Thundy AV (Thunderbird Antivirus)

Thanks for your interest in contributing! Please follow these steps to make contributions easy to review and land:

1. Fork the repo and create a feature branch named `feat/<short-description>` or `fix/<short-description>`.
2. Keep changes small and focused. Open an issue first for larger changes.
3. Write tests for new behavior and ensure existing tests pass: `npm test` (runs all `node:test` files).
4. Before committing, run the checks that exist in this repository: `node ./scripts/pre-submit-checks.js` and
   `npx web-ext lint` (there is no `npm run lint` script).
5. Use conventional commit messages (e.g., `feat: add scanner option`, `fix: handle null pointer`).
6. Push your branch and open a pull request targeting `main`.
7. Link related issues in the PR description and include a short testing guide.

Review process
- Pull requests are reviewed by maintainers; expect constructive feedback.
- Keep commits squashed or allow maintainers to squash during merge.

Developer environment
- See `docs/quickstart.md` for build and run instructions.

## Translating the Thunderbird add-on

Edit the English source in `_locales/en/messages.json`. Give ambiguous labels and security or consent text a `description` when translators need context. Keep message keys stable and use placeholders for values supplied by the add-on. Regenerate the bundled fallback with `node scripts/generate-i18n-fallback.js` after editing the source.

Create the exchange files in a scratch directory outside the add-on and use fresh output filenames. Run the commands from the add-on repository. The locale must match a target in `scripts/locale-catalogs.js`.

```sh
npm run i18n:export -- --locale uk --out <scratch>/thundy-uk.json
npm run i18n:export -- --locale de --since <previous-source-commit> --out <scratch>/thundy-de.json
npm run i18n:import -- --in <scratch>/thundy-uk.json --out <scratch>/messages.json
```

- The export includes every source message for a new locale and missing messages for a shipped locale. Use `--since` with the commit that supplied the previous English source to include changed messages as well.
- Fill in only the `translation` fields in the versioned UTF-8 JSON. Preserve names, keys, source text, descriptions, placeholder definitions and the number of occurrences of tokens such as `$SCORE$`, `$1` and `$$`. Move tokens within a sentence as required by the target language. Use `null` for entries still awaiting translation.
- Import creates a catalog for review and preserves existing translations outside the supplied entries. Keep adding completed rows to the same exchange file across batches for a new locale. If the import reports that a source entry changed, export it again and revisit its translation.
- Review warning, consent and external-transfer wording before shipping a locale. Once a new catalog is complete, put its `messages.json` in `_locales/<locale>/`, using `_` in place of `-` in the directory name, and move its entry from `plannedLocales` into `locales`. Run `npm run check:i18n`, `npm test` and the package checks. Verify the locale in Thunderbird's add-on settings and setup wizard. Add further translation targets under `plannedLocales`.
- For an existing shipped language, list an intentionally deferred new key under its locale in `pendingTranslations`. The check reports these gaps and the add-on displays English for them. Remove the entry when its translation lands. Every manifest message is required in every shipped language.

Thank you for contributing!
