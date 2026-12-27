# Formula2TikZGraph

<p align="center">
  <img src="logo.svg" alt="Formula2TikZGraph logo" width="160">
</p>

[English](README.md) | **简体中文** | [Español](README.es.md)

一个思源笔记插件：把 LaTeX 数学公式转换为完整的 TikZ 图像代码，可直接交给 [siyuan-embed-tikz](https://github.com/YuxinZhaozyx/siyuan-embed-tikz) 等 TikZ 渲染/编译插件使用。本插件不负责编译或渲染 LaTeX。

## 使用方式

1. 在编辑器中输入 `/formtotikz`（或在命令面板中执行 **Formula to TikZ**）。
2. 在第一个公式区块中输入公式，例如 `x^2`、`\sqrt{x}`、`\sin(x)`、`\frac{1}{x}`、`x=1` 或 `(2,3)`。点击最后一个区块下方的 **Add another** 可添加更多公式区块（最多 15 个）；每个区块都有自己的线条颜色、线条样式、线条粗细和公式显示开关，多余的区块可用 **Remove** 移除，也可用眼睛按钮隐藏/显示，或拖动区块顶部的六点手柄调整顺序。
3. 在上方的全局选项中调整设置，右侧会实时显示从 `\documentclass` 到 `\end{document}` 的完整 LaTeX 文档以及图形的小型可视化预览。
4. 点击 **Copy** 复制 TikZ 代码，或在已安装并启用 [siyuan-embed-tikz](https://github.com/YuxinZhaozyx/siyuan-embed-tikz) 时点击 **Compile** 直接编译。
5. 再次打开对话框时会保留上次使用的全局选项和公式。

### 全局选项

* **Domain (X axis)**：X 轴显示的最小值与最大值。
* **Range (Y axis)**：Y 轴显示的最小值与最大值。刻度间距会自动计算，大范围也不会导致刻度数字拥挤。
* **Show axis numbers**：是否显示坐标轴数字。
* **Show reference lines**：是否显示浅灰色参考网格线。
* **Line colors for dark mode**：默认开启；输出反相后的颜色，使深色模式 TikZ 渲染器正确显示所有所选颜色。

### 每个公式的选项

* **LaTeX formula**：要绘制的关于 `x` 的函数、`x = f(y)` 关系（包括 `x=1` 这样的竖线）或坐标点 `(x, y)`。
* **Line color**：该公式曲线的颜色，可用颜色选择器或直接输入十六进制颜色。
* **Stroke style**：从四个线条预览图标中选择：普通（实线）、虚线 70/30、短虚线或混合虚线。
* **Line width**：以磅为单位增加或减少该公式的线条粗细。
* **Show formula**：是否在左上角以曲线同色显示格式化后的公式；函数按顺序自动命名为 `f(x)`、`f_1(x)`、`f_2(x)` 等，而非函数输入则保留用户输入的文字。标签按每列 5 个排列，15 个公式会显示为 3 列。

### 支持的公式

支持关于 `x` 的函数、`x = f(y)` 关系以及坐标点：

* 运算：`+`、`-`、`*`、`/`、`^`、括号以及隐式乘法（`2x`、`2(x+1)`）。
* LaTeX 命令：`\frac`、`\sqrt`、`\sqrt[n]`、`\left`、`\right`、`\cdot`、`\times`、`\div`、`\pi`。
* 函数：`\sin`、`\cos`、`\tan`、`\cot`、`\sec`、`\csc`、`\arcsin`、`\arccos`、`\arctan`、双曲函数、`\ln`（自然对数）、`\log`（以 10 为底）、`\log_b(x)` / `\log_{2}(x)`（指定底数）、`\exp`、`|x|` / `abs(x)`、`floor(x)`、`ceil(x)`。
* 常量：`\pi` 与 `e`。
* 赋值与非函数：`y = x^2`、`f(x) = \sqrt{x}`、`x = f(y)`（如 `x=1` 或 `x=y`）以及点 `(2,3)`。奇次根和奇分母有理幂会正确绘制负值（例如 `x^(1/3)` 与 `\sqrt[3]{x}`）。

输出文档只依赖标准 TikZ、`amsmath` 和 `amssymb`；曲线在间断附近自适应采样并在不连续处断开，坐标轴和参考网格由插件显式生成。

## 开发

* 将仓库克隆到思源工作空间之外，并运行 `pnpm install`。
* 本地开发时可把仓库软链接到 `{测试工作空间}/data/plugins/Formula2TikZGraph` 并运行 `pnpm dev`。
* 使用 `pnpm test` 运行测试，使用 `pnpm exec tsc --noEmit` 检查类型。
* 运行 `pnpm build` 生成 `package.zip`。
