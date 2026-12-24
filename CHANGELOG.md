# Changelog

## v0.1.3

* Added explicit-base logarithms such as `\log_2(x)` and `\log_{10}(x)`, keeping `\log(x)` as base 10 and `\ln(x)` as natural logarithm.
* Added validation for invalid logarithm bases and clear errors for missing bases, duplicate bases, and subscripts on other functions.
* Updated documentation and aligned plugin and package versions to `0.1.3`.

## v0.1.2

* Set `frontends` and `backends` to `["all"]` in `plugin.json`.
* Aligned plugin and package versions to `0.1.2`.

## v0.1.1

* Updated the plugin logo to reflect the copyright-related adjustment.
* Regenerated `icon.png` (160×160) from the new `logo.svg`.
* Rebuilt `package.zip` with the updated logo and icon; READMEs use the updated `logo.svg` automatically.

## v0.1.0

* Initial release: `/formtotikz` command opens a two-pane Formula to TikZ dialog with live TikZ output.
* Supports up to five formula sections, each with its own color and formula visibility toggle, with stacked top-left formula labels.
* Global options for domain, range, axis numbers, reference lines, and the dark-mode color inversion fix.
