import assert from "node:assert/strict";
import {existsSync, readFileSync} from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/formula.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
    compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
    },
}).outputText;
const formulaModule = {exports: {}};
new Function("exports", "module", "require", compiled)(formulaModule.exports, formulaModule, (name) => {
    throw new Error(`Unexpected import in src/formula.ts: ${name}`);
});
const {
    DEFAULT_GRAPH_OPTIONS,
    MAX_FORMULAS,
    convertFormulaToTikZ,
    convertFormulasToTikZ,
    getNiceTicks,
    invertHexColor,
} = formulaModule.exports;

function options(overrides = {}) {
    return {
        formula: "x^2",
        ...DEFAULT_GRAPH_OPTIONS,
        ...overrides,
    };
}

function convert(overrides = {}) {
    const result = convertFormulaToTikZ(options(overrides));
    assert.equal(result.ok, true, result.ok ? "" : result.error);
    return result;
}

function plotCoordinates(tikz) {
    return [...tikz.matchAll(/plot coordinates \{([\s\S]*?)\};/g)]
        .map(match => match[1].replace(/\s+/g, " ").trim())
        .join("|");
}

function curvePoints(tikz) {
    return [...plotCoordinates(tikz).matchAll(/\((-?[\d.]+),(-?[\d.]+)\)/g)]
        .map(match => ({x: Number(match[1]), y: Number(match[2])}));
}

test("generates a complete standalone TikZ document for x^2", () => {
    const result = convert();
    assert.match(result.tikz, /^\\documentclass\[tikz,border=12pt\]\{standalone\}/);
    assert.match(result.tikz, /\\begin\{tikzpicture\}/);
    assert.match(result.tikz, /\\end\{tikzpicture\}/);
    assert.match(result.tikz, /\\end\{document\}\n$/);
    assert.match(result.tikz, /\\definecolor\{plotcolor\}\{HTML\}\{2563EB\}/);
    assert.match(result.tikz, /\\draw\[plotcolor, line width=1\.2pt\] plot coordinates \{/);
    assert.match(result.tikz, /\\node\[anchor=north west, inner sep=2pt, font=\\small, text=plotcolor\] at \(0\.35,7\.15\) \{\$f\(x\) = x\^2\$\};/);
    assert.match(result.tikz, /\{\$x\$\};/);
    assert.match(result.tikz, /\{\$y\$\};/);
    assert.doesNotMatch(result.tikz, /\{\$0\$\}/);
    assert.doesNotMatch(result.tikz, /NaN|Infinity|undefined/);
});

test("parses common LaTeX forms and implicit multiplication", () => {
    for (const formula of [
        "x^2",
        "\\sqrt{x}",
        "\\sqrt[3]{x}",
        "x^{2}",
        "2x + 1",
        "\\frac{1}{x}",
        "\\frac{x^2 + 1}{x}",
        "\\sin(x)",
        "sin(x)",
        "\\sin^2(x)",
        "\\sin x",
        "\\sinx",
        "\\sqrtx",
        "\\cos(2x)",
        "e^x",
        "|x|",
        "\\left|x\\right|",
        "2\\pi",
        "\\log(x)",
        "\\ln(x)",
        "log_2(x)",
        "\\log_2(x)",
        "\\log_{2}(x)",
        "\\log_{10}(x)",
        "\\log_{\\frac{1}{2}}(x)",
        "\\log_2 x",
        "\\log_2^2(x)",
        "\\log^2_2(x)",
    ]) {
        const result = convert({formula});
        assert.match(result.tikz, /plot coordinates/);
        assert.doesNotMatch(result.tikz, /NaN|Infinity/);
    }
});

test("supports logarithms with explicit bases", () => {
    const bounds = {xMin: 0.1, xMax: 10, yMin: -5, yMax: 5};
    const base2 = convert({formula: "\\log_2(x)", ...bounds});
    const natural = convert({formula: "\\frac{\\ln(x)}{\\ln(2)}", ...bounds});
    assert.equal(plotCoordinates(base2.tikz), plotCoordinates(natural.tikz));
    assert.match(base2.tikz, /\{\$f\(x\) = \\log_2\(x\)\$\};/);

    const base10 = convert({formula: "\\log_{10}(x)", ...bounds});
    const common = convert({formula: "\\log(x)", ...bounds});
    assert.equal(plotCoordinates(base10.tikz), plotCoordinates(common.tikz));

    const baseE = convert({formula: "\\log_{e}(x)", ...bounds});
    const neperian = convert({formula: "\\ln(x)", ...bounds});
    assert.equal(plotCoordinates(baseE.tikz), plotCoordinates(neperian.tikz));

    const exact = convert({formula: "\\log_2(8)", xMin: 0, xMax: 1, yMin: 0, yMax: 3});
    assert.match(exact.tikz, /plot coordinates/);
    assert.match(exact.tikz, /\(0,7\.5\)/);

    const squared = convert({formula: "(\\log_2(x))^2", ...bounds});
    assert.equal(plotCoordinates(convert({formula: "\\log_2^2(x)", ...bounds}).tikz), plotCoordinates(squared.tikz));
    assert.equal(plotCoordinates(convert({formula: "\\log^2_2(x)", ...bounds}).tikz), plotCoordinates(squared.tikz));

    const nonPositiveBase = convert({formula: "\\log_{-2}(x)", ...bounds});
    assert.match(nonPositiveBase.warning, /no visible points/);
});

test("generates an SVG preview that follows the graph options", () => {
    const result = convert({formula: "x^2", showReferenceLines: true, showAxisNumbers: true});
    assert.match(result.previewSvg, /^<svg /);
    assert.match(result.previewSvg, /class="f2t-preview-grid"/);
    assert.match(result.previewSvg, /class="f2t-preview-curves"/);
    assert.match(result.previewSvg, /stroke="#2563EB"/);
    assert.match(result.previewSvg, /f2t-preview-tick-label/);
    assert.match(result.previewSvg, /f\(x\) = x\^2/);

    const minimal = convert({
        formula: "x",
        showReferenceLines: false,
        showAxisNumbers: false,
        showFormula: false,
    });
    assert.doesNotMatch(minimal.previewSvg, /f2t-preview-grid/);
    assert.doesNotMatch(minimal.previewSvg, /f2t-preview-tick-label/);
    assert.doesNotMatch(minimal.previewSvg, /f2t-preview-formula-label/);

    const multiple = convertFormulasToTikZ({
        formulas: [
            {formula: "x", color: "#ff0000", showFormula: false, strokeStyle: "long-dash"},
            {formula: "x^2", color: "#00ff00", showFormula: true, strokeStyle: "short-dash"},
        ],
        xMin: -10,
        xMax: 10,
        yMin: -10,
        yMax: 10,
        showAxisNumbers: true,
        showReferenceLines: true,
    });
    assert.equal(multiple.ok, true, multiple.ok ? "" : multiple.error);
    assert.match(multiple.previewSvg, /stroke="#FF0000"/);
    assert.match(multiple.previewSvg, /stroke-dasharray="0\.247 0\.106"/);
    assert.match(multiple.previewSvg, /stroke="#00FF00"/);
    assert.match(multiple.previewSvg, /stroke-dasharray="0\.124 0\.053"/);

    const previewTint = convertFormulasToTikZ({
        formulas: [{formula: "x", color: "#FF0000", previewColor: "#0000FF", showFormula: true}],
        xMin: -10,
        xMax: 10,
        yMin: -10,
        yMax: 10,
        showAxisNumbers: true,
        showReferenceLines: true,
    });
    assert.equal(previewTint.ok, true, previewTint.ok ? "" : previewTint.error);
    assert.match(previewTint.tikz, /\\definecolor\{plotcolor\}\{HTML\}\{FF0000\}/);
    assert.match(previewTint.previewSvg, /stroke="#0000FF"/);
    assert.match(previewTint.previewSvg, /fill="#0000FF"/);
});

test("handles constant formulas and optional assignments", () => {
    const constant = convert({formula: "3"});
    assert.match(constant.tikz, /\{\$f\(x\) = 3\$\};/);
    assert.match(constant.tikz, /plot coordinates/);

    const assigned = convert({formula: "y = x^2"});
    assert.match(assigned.tikz, /\{\$y = x\^2\$\};/);

    const declared = convert({formula: "f(x)=\\sqrt{x}"});
    assert.match(declared.tikz, /\{\$f\(x\) = \\sqrt\{x\}\$\};/);

    const delimited = convert({formula: "$$\\frac{1}{x}$$"});
    assert.match(delimited.tikz, /\{\$f\(x\) = \\frac\{1\}\{x\}\$\};/);
});

test("respects color and display toggles", () => {
    const colored = convert({color: "#ff0000"});
    assert.match(colored.tikz, /\\definecolor\{plotcolor\}\{HTML\}\{FF0000\}/);

    const invalidColor = convert({color: "not-a-color"});
    assert.match(invalidColor.tikz, /\\definecolor\{plotcolor\}\{HTML\}\{2563EB\}/);

    assert.equal(invertHexColor("#2563EB"), "#DA9C14");
    assert.equal(invertHexColor("2563eb"), "#DA9C14");
    assert.equal(invertHexColor("#fff"), "#000000");
    assert.equal(invertHexColor("invalid"), "#DA9C14");
    const inverted = convert({color: invertHexColor("#2563EB")});
    assert.match(inverted.tikz, /\\definecolor\{plotcolor\}\{HTML\}\{DA9C14\}/);

    const noNumbers = convert({showAxisNumbers: false});
    assert.doesNotMatch(noNumbers.tikz, /font=\\scriptsize/);
    assert.doesNotMatch(noNumbers.tikz, /\{\$-?10\$\}/);

    const noGrid = convert({showReferenceLines: false});
    assert.doesNotMatch(noGrid.tikz, /gray!30/);

    const noFormula = convert({showFormula: false});
    assert.doesNotMatch(noFormula.tikz, /% Formula label/);
    assert.doesNotMatch(noFormula.tikz, /\{\$f\(x\) = x\^2\$\};/);
    assert.doesNotMatch(noFormula.tikz, /text=plotcolor/);
});

test("adapts tick spacing for large domains and ranges", () => {
    const ticks = getNiceTicks(-10000, 10000, 8);
    assert.ok(ticks.length >= 5 && ticks.length <= 12, `unexpected tick count: ${ticks.length}`);
    assert.equal(ticks[0], -10000);
    assert.equal(ticks[ticks.length - 1], 10000);
    assert.ok(ticks.includes(0));
    const step = ticks[1] - ticks[0];
    assert.ok(step >= 1000, `tick step is too small: ${step}`);
    for (let i = 1; i < ticks.length; i++) {
        assert.ok(Math.abs((ticks[i] - ticks[i - 1]) - step) < 1e-6);
    }

    const result = convert({formula: "x", xMin: -10000, xMax: 10000, yMin: -50000, yMax: 50000});
    assert.match(result.tikz, /-10000/);
    assert.match(result.tikz, /\{\$10000\$\}/);
    assert.match(result.tikz, /\{\$-40000\$\}/);
    assert.ok((result.tikz.match(/font=\\scriptsize/g) || []).length <= 24);
});

test("clips curves exactly at the plot boundary", () => {
    const top = convert({formula: "x^4", xMin: -10, xMax: 10, yMin: -10, yMax: 100});
    const topPoints = curvePoints(top.tikz);
    const topEdge = topPoints.filter(point => Math.abs(point.y - 7.5) < 1e-9);
    assert.equal(topEdge.length, 2);
    assert.ok(Math.abs(topEdge[0].x - 4.103) < 0.002);
    assert.ok(Math.abs(topEdge[1].x - 7.897) < 0.002);
    for (const point of topPoints) {
        assert.ok(point.x >= -1e-9 && point.x <= 12 + 1e-9);
        assert.ok(point.y >= -1e-9 && point.y <= 7.5 + 1e-9);
    }

    const bottom = convert({formula: "-x^4", xMin: -10, xMax: 10, yMin: -100, yMax: 10});
    const bottomPoints = curvePoints(bottom.tikz);
    const bottomEdge = bottomPoints.filter(point => Math.abs(point.y) < 1e-9);
    assert.equal(bottomEdge.length, 2);
    assert.ok(Math.abs(bottomEdge[0].x - 4.103) < 0.002);
    assert.ok(Math.abs(bottomEdge[1].x - 7.897) < 0.002);
});

test("splits curves at discontinuities", () => {
    const result = convert({formula: "1/x", xMin: -10, xMax: 10, yMin: -10, yMax: 10});
    const curveDraws = result.tikz.match(/\\draw\[plotcolor, line width=1\.2pt\]/g) || [];
    assert.ok(curveDraws.length >= 2, `expected separate curve segments, got ${curveDraws.length}`);
    const coords = [...result.tikz.matchAll(/\((-?[\d.]+),(-?[\d.]+)\)/g)];
    for (const match of coords) {
        assert.ok(Number(match[1]) >= -0.01 && Number(match[1]) <= 12.01);
        assert.ok(Number(match[2]) >= -0.01 && Number(match[2]) <= 7.51);
    }
});

test("reports clear errors for invalid formulas and bounds", () => {
    const cases = [
        [{formula: ""}, /Enter a LaTeX formula/],
        [{formula: "   "}, /Enter a LaTeX formula/],
        [{formula: "x +"}, /Unexpected end/],
        [{formula: "\\sqrt{x"}, /Missing closing/],
        [{formula: "x + y"}, /Unsupported variable "y"/],
        [{formula: "\\unknown{x}"}, /Unsupported LaTeX command/],
        [{formula: "\\log_"}, /Missing base for \\log/],
        [{formula: "\\log_2"}, /Missing argument for \\log/],
        [{formula: "\\log_{2}_{3}(x)"}, /Only one logarithm base/],
        [{formula: "\\sin_2(x)"}, /Subscript base is only supported/],
        [{formula: "\\log_a(x)"}, /Unsupported variable "a"/],
        [{formula: "\\log_{2}(x"}, /Missing closing/],
        [{formula: "f(t) = t^2"}, /Unsupported equation/],
        [{formula: "x = 1 = 2"}, /Only one '='/],
        [{formula: "x", xMin: 10, xMax: -10}, /Domain minimum must be less/],
        [{formula: "x", xMin: 0, xMax: 0}, /Domain minimum must be less/],
        [{formula: "x", yMin: 5, yMax: 5}, /Range minimum must be less/],
        [{formula: "x", xMin: Number.NaN, xMax: 10}, /Domain minimum must be a valid number/],
        [{formula: "x", yMin: -10, yMax: Infinity}, /Range maximum must be a valid number/],
    ];
    for (const [overrides, pattern] of cases) {
        const result = convertFormulaToTikZ(options(overrides));
        assert.equal(result.ok, false, `expected failure for ${JSON.stringify(overrides)}`);
        assert.match(result.error, pattern);
    }
});

test("warns when the curve is outside the visible range", () => {
    const result = convert({formula: "x^2 + 1000", yMin: -10, yMax: 10});
    assert.match(result.warning, /no visible points/);
    assert.match(result.tikz, /\\begin\{tikzpicture\}/);
});

test("supports multiple formulas with independent colors and stacked labels", () => {
    const result = convertFormulasToTikZ({
        formulas: [
            {formula: "x", color: "#2563eb", showFormula: true},
            {formula: "x^2", color: "#dc2626", showFormula: true},
            {formula: "", color: "#16a34a", showFormula: true},
            {formula: "3", color: "#16a34a", showFormula: false},
        ],
        xMin: -10,
        xMax: 10,
        yMin: -10,
        yMax: 10,
        showAxisNumbers: true,
        showReferenceLines: true,
    });
    assert.equal(result.ok, true, result.ok ? "" : result.error);
    assert.equal(result.labels.length, 3);
    assert.match(result.tikz, /\\definecolor\{plotcolor\}\{HTML\}\{2563EB\}/);
    assert.match(result.tikz, /\\definecolor\{plotcolor2\}\{HTML\}\{DC2626\}/);
    assert.match(result.tikz, /\\definecolor\{plotcolor3\}\{HTML\}\{16A34A\}/);
    assert.match(result.tikz, /\\draw\[plotcolor, line width=1\.2pt\]/);
    assert.match(result.tikz, /\\draw\[plotcolor2, line width=1\.2pt\]/);
    assert.match(result.tikz, /\\draw\[plotcolor3, line width=1\.2pt\]/);
    assert.match(
        result.tikz,
        /\\node\[anchor=north west, inner sep=2pt, font=\\small, text=plotcolor\] at \(0\.35,7\.15\) \{\$f\(x\) = x\$\};/,
    );
    assert.match(
        result.tikz,
        /\\node\[anchor=north west, inner sep=2pt, font=\\small, text=plotcolor2\] at \(0\.35,6\.73\) \{\$f\(x\) = x\^2\$\};/,
    );
    assert.doesNotMatch(result.tikz, /\{\$f\(x\) = 3\$\}/);
    assert.doesNotMatch(result.tikz, /text=plotcolor3/);

    const five = convertFormulasToTikZ({
        formulas: Array.from({length: MAX_FORMULAS}, (_, index) => ({
            formula: `x + ${index}`,
            color: "#2563eb",
            showFormula: index % 2 === 0,
        })),
        xMin: -10,
        xMax: 10,
        yMin: -10,
        yMax: 10,
        showAxisNumbers: true,
        showReferenceLines: true,
    });
    assert.equal(five.ok, true, five.ok ? "" : five.error);

    const six = convertFormulasToTikZ({
        formulas: Array.from({length: MAX_FORMULAS + 1}, () => ({
            formula: "x",
            color: "#2563eb",
            showFormula: true,
        })),
        xMin: -10,
        xMax: 10,
        yMin: -10,
        yMax: 10,
        showAxisNumbers: true,
        showReferenceLines: true,
    });
    assert.equal(six.ok, false);
    assert.match(six.error, /maximum of 5 formulas/i);

    const blankFirstInvalidSecond = convertFormulasToTikZ({
        formulas: [
            {formula: "", color: "#2563eb", showFormula: true},
            {formula: "x +", color: "#dc2626", showFormula: true},
        ],
        xMin: -10,
        xMax: 10,
        yMin: -10,
        yMax: 10,
        showAxisNumbers: true,
        showReferenceLines: true,
    });
    assert.equal(blankFirstInvalidSecond.ok, false);
    assert.match(blankFirstInvalidSecond.error, /^Formula 2:/);

    const blank = convertFormulasToTikZ({
        formulas: [{formula: "  ", color: "#2563eb", showFormula: true}],
        xMin: -10,
        xMax: 10,
        yMin: -10,
        yMax: 10,
        showAxisNumbers: true,
        showReferenceLines: true,
    });
    assert.equal(blank.ok, false);
    assert.match(blank.error, /Enter a LaTeX formula/);
});

test("supports per-formula stroke styles", () => {
    const result = convertFormulasToTikZ({
        formulas: [
            {formula: "x", color: "#2563eb", showFormula: false, strokeStyle: "solid"},
            {formula: "x", color: "#dc2626", showFormula: false, strokeStyle: "long-dash"},
            {formula: "x", color: "#16a34a", showFormula: false, strokeStyle: "short-dash"},
            {formula: "x", color: "#7c3aed", showFormula: false, strokeStyle: "mixed-dash"},
            {formula: "x", color: "#0891b2", showFormula: false, strokeStyle: "unknown"},
        ],
        xMin: -10,
        xMax: 10,
        yMin: -10,
        yMax: 10,
        showAxisNumbers: true,
        showReferenceLines: true,
    });
    assert.equal(result.ok, true, result.ok ? "" : result.error);
    assert.match(result.tikz, /\\draw\[plotcolor, line width=1\.2pt\] plot coordinates/);
    assert.match(result.tikz, /\\draw\[plotcolor2, line width=1\.2pt, dash pattern=on 7pt off 3pt\] plot coordinates/);
    assert.match(result.tikz, /\\draw\[plotcolor3, line width=1\.2pt, dash pattern=on 3\.5pt off 1\.5pt\] plot coordinates/);
    assert.match(
        result.tikz,
        /\\draw\[plotcolor4, line width=1\.2pt, dash pattern=on 7pt off 3pt on 3\.5pt off 1\.5pt\] plot coordinates/,
    );
    assert.match(result.tikz, /\\draw\[plotcolor5, line width=1\.2pt\] plot coordinates/);
});

test("slash command and i18n keys are present", () => {
    const indexSource = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
    assert.match(indexSource, /protyleSlash/);
    assert.match(indexSource, /filter:\s*\[\s*"formtotikz"/);
    assert.match(indexSource, /xlink:href="#iconMath"/);
    assert.match(indexSource, /data-f2t="preview"/);
    assert.match(indexSource, /result\.previewSvg/);
    assert.match(indexSource, /previewElement\.classList\.toggle\("is-dark"/);
    assert.match(indexSource, /previewColor:\s*selectedColor/);
    assert.match(indexSource, /invertForDarkMode:\s*true/);
    assert.match(indexSource, /GRAPH_STATE_VERSION/);
    assert.match(indexSource, /addCommand/);
    assert.match(indexSource, /convertFormulasToTikZ/);
    assert.match(indexSource, /loadData\(GRAPH_STATE_STORAGE\)/);
    assert.match(indexSource, /saveData\(GRAPH_STATE_STORAGE/);
    assert.match(indexSource, /invertHexColor/);
    assert.match(indexSource, /data-f2t="invertColor"/);
    assert.match(indexSource, /MAX_FORMULAS/);
    assert.match(indexSource, /addAnother/);
    assert.match(indexSource, /strokeButtons/);
    assert.match(indexSource, /f2t-stroke-option/);
    assert.match(indexSource, /stroke-dasharray/);
    assert.match(indexSource, /dashArray: "14 6 7 3"/);
    assert.match(indexSource, /data-f2t="formulas"/);

    const en = JSON.parse(readFileSync(new URL("../src/i18n/en.json", import.meta.url), "utf8"));
    const zh = JSON.parse(readFileSync(new URL("../src/i18n/zh-CN.json", import.meta.url), "utf8"));
    assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort());
    assert.equal(en.formulaLabel, "LaTeX formula");
    assert.equal(en.domainLabel, "Domain (X axis)");
    assert.equal(en.rangeLabel, "Range (Y axis)");
    assert.equal(en.lineColorLabel, "Line color");
    assert.equal(en.strokeStyleLabel, "Stroke style");
    assert.equal(en.strokeStyleSolid, "Normal");
    assert.equal(en.strokeStyleLongDash, "Dashed 70/30");
    assert.equal(en.strokeStyleShortDash, "Short dashes");
    assert.equal(en.strokeStyleMixedDash, "Mixed dashes");
    assert.equal(en.invertColorLabel, "Line colors for dark mode");
    assert.equal(en.showAxisNumbersLabel, "Show axis numbers");
    assert.equal(en.showReferenceLinesLabel, "Show reference lines");
    assert.equal(en.showFormulaLabel, "Show formula");
    assert.equal(en.previewLabel, "Preview");
    assert.equal(zh.previewLabel, "预览");
    assert.equal(en.globalOptionsLabel, "Graph options");
    assert.equal(en.addAnother, "Add another");
    assert.equal(en.remove, "Remove");
    assert.equal(en.formulaSectionTitle, "Formula ${number}");
});

test("plugin metadata and READMEs include the logo and Spanish alternative", () => {
    const manifest = JSON.parse(readFileSync(new URL("../plugin.json", import.meta.url), "utf8"));
    assert.equal(manifest.readme.default, "README.md");
    assert.equal(manifest.readme["zh-CN"], "README.zh-CN.md");
    assert.equal(manifest.readme.es, "README.es.md");
    assert.ok(manifest.description.es);
    assert.equal(manifest.icon, "icon.png");
    assert.ok(existsSync(new URL("../logo.svg", import.meta.url)));
    assert.ok(existsSync(new URL("../icon.png", import.meta.url)));
    for (const readme of ["README.md", "README.zh-CN.md", "README.es.md"]) {
        const content = readFileSync(new URL(`../${readme}`, import.meta.url), "utf8");
        assert.match(content, /logo\.svg/);
    }
});
