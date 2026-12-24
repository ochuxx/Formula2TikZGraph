# Formula2TikZGraph

<p align="center">
  <img src="logo.svg" alt="Formula2TikZGraph logo" width="160">
</p>

**English** | [简体中文](README.zh-CN.md) | [Español](README.es.md)

A SiYuan plugin that converts a LaTeX math formula into complete TikZ graph code, ready to hand to a TikZ rendering/compiler plugin such as [siyuan-embed-tikz](https://github.com/YuxinZhaozyx/siyuan-embed-tikz). It does not compile or render LaTeX itself.

## Usage

1. In the editor, type `/formtotikz` (or run **Formula to TikZ** from the command palette).
2. Enter a formula in the left pane, for example `x^2`, `\sqrt{x}`, `\sin(x)` or `\frac{1}{x}`.
3. Adjust the options below the formula. The right pane updates live with a full LaTeX document from `\documentclass` to `\end{document}`.
4. Use **Copy** to copy the TikZ code into a plugin that compiles TikZ.

### Options

* **Domain (X axis)** — minimum and maximum values shown on the x axis.
* **Range (Y axis)** — minimum and maximum values shown on the y axis. Tick spacing is calculated automatically, so very large or very small intervals do not overcrowd the axes.
* **Line color** — color used for the plotted curve. **For dark mode** emits the inverted color so dark-mode TikZ renderers display the selected color correctly.
* **Show axis numbers** — toggle the numeric labels on both axes.
* **Show reference lines** — toggle the light gray background grid.
* **Show formula** — show the formatted formula in the top-left corner using the same color as the curve; a bare expression such as `3` is displayed as `f(x) = 3`.

### Supported formulas

The converter understands a single function of `x`:

* Operations: `+`, `-`, `*`, `/`, `^`, parentheses, implicit multiplication (`2x`, `2(x+1)`).
* LaTeX commands: `\frac`, `\sqrt`, `\sqrt[n]`, `\left`, `\right`, `\cdot`, `\times`, `\div`, `\pi`.
* Functions: `\sin`, `\cos`, `\tan`, `\cot`, `\sec`, `\csc`, `\arcsin`, `\arccos`, `\arctan`, hyperbolic functions, `\ln`, `\log`, `\exp`, `|x|` / `abs(x)`, `floor(x)`, `ceil(x)`.
* Constants: `\pi` and `e`.
* Optional assignment: `y = x^2`, `f(x) = \sqrt{x}`; the left-hand side is kept in the displayed label. Other equations, implicit equations, and other variables are not supported.

The generated document uses only standard TikZ, `amsmath`, and `amssymb`; curves are sampled and split across discontinuities, and the reference grid and axes are drawn explicitly.

## Development

* Clone the repository outside SiYuan workspaces and install dependencies with `pnpm install`.
* For live development, link the repository into `{test workspace}/data/plugins/Formula2TikZGraph` and run `pnpm dev`.
* Run tests with `pnpm test` and type-check with `pnpm exec tsc --noEmit`.
* Run `pnpm build` to produce `package.zip`.
