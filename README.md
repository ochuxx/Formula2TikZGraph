# Formula2TikZGraph

<p align="center">
  <img src="logo.svg" alt="Formula2TikZGraph logo" width="160">
</p>

**English** | [简体中文](README.zh-CN.md) | [Español](README.es.md)

A SiYuan plugin that converts a LaTeX math formula into complete TikZ graph code, ready to hand to a TikZ rendering/compiler plugin such as [siyuan-embed-tikz](https://github.com/YuxinZhaozyx/siyuan-embed-tikz). It does not compile or render LaTeX itself.

## Usage

1. In the editor, type `/formtotikz` (or run **Formula to TikZ** from the command palette).
2. Enter a formula in the first formula section, for example `x^2`, `\sqrt{x}`, `\sin(x)`, `\frac{1}{x}`, `x=1` or `(2,3)`. Use **Add another** below the last section to add more formula sections (up to 15); each section has its own line color, stroke style, line width and formula visibility toggle. Extra sections can be removed with **Remove**, hidden or shown with the eye button, or reordered by dragging the six-dot handle at the top of the section.
3. Adjust the global options above the formula sections. The right pane updates live with a full LaTeX document from `\documentclass` to `\end{document}` and a small visual preview of the graph.
4. Use **Copy** to copy the TikZ code, or **Compile** to send it directly to the [siyuan-embed-tikz](https://github.com/YuxinZhaozyx/siyuan-embed-tikz) plugin when it is installed and enabled.
5. The dialog remembers the last global options and formulas you used when you open it again.

### Global options

* **Domain (X axis)** — minimum and maximum values shown on the x axis.
* **Range (Y axis)** — minimum and maximum values shown on the y axis. Tick spacing is calculated automatically, so very large or very small intervals do not overcrowd the axes.
* **Show axis numbers** — toggle the numeric labels on both axes.
* **Show reference lines** — toggle the light gray background grid.
* **Line colors for dark mode** — enabled by default; emits inverted colors so dark-mode TikZ renderers display all selected colors correctly.

### Per-formula options

* **LaTeX formula** — the function of `x` to plot, a relation `x = f(y)` (including vertical lines such as `x=1`), or a coordinate point `(x, y)`.
* **Line color** — color used for that formula's curve, selectable with the color picker or by typing a hexadecimal value.
* **Stroke style** — pick one of the four line preview icons: Normal (solid), Dashed 70/30, Short dashes, or Mixed dashes.
* **Line width** — increase or decrease the stroke width for that formula in points.
* **Show formula** — show the formatted formula in the top-left corner using the same color as its curve. Function labels are named automatically in order (`f(x)`, `f_1(x)`, `f_2(x)`, …), while non-function inputs keep the text written by the user. Labels are arranged in columns of five, so fifteen formulas form three columns.

### Supported formulas

The converter understands functions of `x`, relations of the form `x = f(y)`, and coordinate points:

* Operations: `+`, `-`, `*`, `/`, `^`, parentheses, implicit multiplication (`2x`, `2(x+1)`).
* LaTeX commands: `\frac`, `\sqrt`, `\sqrt[n]`, `\left`, `\right`, `\cdot`, `\times`, `\div`, `\pi`.
* Functions: `\sin`, `\cos`, `\tan`, `\cot`, `\sec`, `\csc`, `\arcsin`, `\arccos`, `\arctan`, hyperbolic functions, `\ln` (natural), `\log` (base 10), `\log_b(x)` / `\log_{2}(x)` (explicit base), `\exp`, `|x|` / `abs(x)`, `floor(x)`, `ceil(x)`.
* Constants: `\pi` and `e`.
* Assignments and non-functions: `y = x^2`, `f(x) = \sqrt{x}`, `x = f(y)` such as `x=1` or `x=y`, and points such as `(2,3)`. Odd roots and rational powers with odd denominators plot negative values correctly (for example `x^(1/3)` and `\sqrt[3]{x}`).

The generated document uses only standard TikZ, `amsmath`, and `amssymb`; curves are sampled adaptively near discontinuities and split across them, and the reference grid and axes are drawn explicitly.

## Development

* Clone the repository outside SiYuan workspaces and install dependencies with `pnpm install`.
* For live development, link the repository into `{test workspace}/data/plugins/Formula2TikZGraph` and run `pnpm dev`.
* Run tests with `pnpm test` and type-check with `pnpm exec tsc --noEmit`.
* Run `pnpm build` to produce `package.zip`.
