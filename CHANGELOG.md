# Changelog

## v0.2.0

* Curves are now clipped exactly against the plot boundaries instead of stopping at the last sampled point inside the view.
* The last global options and formula sections are saved and restored when reopening the dialog.
* Added a live SVG preview below the TikZ output in the dialog.
* The preview uses a light theme by default and switches to a dark theme when **Line colors for dark mode** is enabled.
* The preview always keeps the originally selected line color, even when **Line colors for dark mode** is enabled; the TikZ output still uses the inverted color.
* Enabled **Line colors for dark mode** by default.
* Added the formula block icon (`iconMath`) to the `/formtotikz` slash menu entry.
* Aligned plugin and package versions to `0.2.0`.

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
