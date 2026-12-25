# Changes

## 3.0.0 2026-12-25

First entry of this change log. Earlier versions are on npm and in the git
history.

* Seneca 4: the peer dependency is `seneca` `^4.0.0`.
* Fix: the plugin loads. Its function was `async`, and Seneca 3 stopped at
  that with `Cannot read properties of undefined (reading 'options')`, as did
  the `seneca` 3.31.0 that 2.1.0 installed. The function is now synchronous.
* New peer dependency `@seneca/entity` `^29.0.0`: polls and votes are stored
  as `sys/poll` and `sys/vote` entities. Load it by its full name:
  `seneca.use('@seneca/entity')`. `seneca-promisify` is no longer needed.
* Node.js 24 or later (`engines.node` `>=24`).
* The package has no runtime dependencies. 2.1.0 installed its own copies of
  `seneca` 3.31.0, `seneca-entity` 17.0.0 and `seneca-promisify` 2.0.0, and
  `prettier`. `assert-plus`, `lodash.groupby`, `lodash.ismatch` and `moment`
  2.29.1, which has published security advisories, are replaced by plain
  JavaScript or were not used.
* Joi is no longer used (B2). The option defaults are built with the `valid`
  builders that Seneca passes: `defaults` is a function of `{ valid }`.
  Messages are checked with the same builders. The rules are the same as
  before, and so are the replies to invalid messages (`why`, `details.path`
  and `details.why_exactly`).
* Unknown top-level options are rejected with `invalid_plugin_option`.
  Seneca 3 ignored them. The texts of option errors are those of Seneca 4.
* Fix: messages that open a poll with the same title at the same time could
  fail with `Cannot read properties of null (reading 'data$')`. The poll is
  now looked up by its title.
* Fix: a vote with `dependents: undefined` succeeds, like one without
  `dependents`. It stored the vote and then failed with `Cannot convert
  undefined or null to object`.
* The files in `lib` are internal. They get the `valid` builders as a
  parameter now, and `Reply` is a class with instance methods.
* README: install line, and a quick example that runs on Seneca 4.
* The package holds only the files that `files` names, now with this change
  log. It shipped the tests and the workflow files before.
* Tests run on `node:test` with `node:assert/strict` and the line coverage
  threshold of 90% (was jasmine 3 and nyc). The 72 tests are the same. New
  ones check every rule for options and messages, the replacements of the
  removed packages and the fixes. devDependencies: `seneca` `^4.0.0`,
  `@seneca/entity` `^29.0.0`, `@seneca/mem-store` `^10.0.0`,
  `seneca-msg-test` `^5.0.0` and `prettier` `^3.3.1`; `faker`, `jasmine`,
  `nyc` and `seneca-mem-store` are removed.
* The `build` script, which only ran prettier, is removed.
* The repository has an `.nvmrc` that selects Node.js 24, and CI tests on
  Node.js 24 and 26.
