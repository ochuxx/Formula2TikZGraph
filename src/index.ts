import {
    Dialog,
    Plugin,
    Protyle,
    getFrontend,
    showMessage,
} from "siyuan";
import {
    DEFAULT_FORMULA_COLORS,
    DEFAULT_GRAPH_OPTIONS,
    MAX_FORMULAS,
    convertFormulasToTikZ,
    invertHexColor,
} from "./formula";
import type {StrokeStyle} from "./formula";
import "./index.scss";

interface FormulaSectionRefs {
    block: HTMLDivElement;
    section: HTMLElement;
    titleElement: HTMLElement;
    removeButton: HTMLButtonElement;
    formulaInput: HTMLTextAreaElement;
    colorInput: HTMLInputElement;
    colorValue: HTMLElement;
    strokeStyle: StrokeStyle;
    strokeButtons: HTMLButtonElement[];
    showFormulaInput: HTMLInputElement;
    addRow: HTMLElement;
    addButton: HTMLButtonElement;
}

const STROKE_OPTIONS: { value: StrokeStyle; labelKey: string; dashArray: string; }[] = [
    {value: "solid", labelKey: "strokeStyleSolid", dashArray: ""},
    {value: "long-dash", labelKey: "strokeStyleLongDash", dashArray: "14 6"},
    {value: "short-dash", labelKey: "strokeStyleShortDash", dashArray: "7 3"},
    {value: "mixed-dash", labelKey: "strokeStyleMixedDash", dashArray: "14 6 7 3"},
];

export default class Formula2TikZGraph extends Plugin {
    declare i18n: Record<string, string>;
    private dialog: Dialog | null = null;
    private copyTimer: ReturnType<typeof setTimeout> | null = null;
    private isMobile = false;

    onload() {
        const frontend = getFrontend();
        this.isMobile = frontend === "mobile" || frontend === "browser-mobile";
        if (window.siyuan.config.readonly || window.siyuan.isPublish) {
            return;
        }

        const title = this.i18n.formulaToTikZ;
        this.protyleSlash = [{
            filter: ["formtotikz", "formula to tikz", "formula2tikz", "tikz graph", title.toLowerCase()],
            html: `<div class="b3-list-item__first">
    <span class="b3-list-item__text">${title}</span>
    <span class="b3-list-item__meta">TikZ</span>
</div>`,
            id: "formtotikz",
            callback: (protyle: Protyle, nodeElement: HTMLElement) => {
                try {
                    const range = protyle?.protyle?.toolbar?.range;
                    if (range && !range.collapsed) {
                        const container = range.startContainer;
                        if (container && (nodeElement?.contains(container) || container.isConnected)) {
                            range.deleteContents();
                            range.collapse(true);
                            if (protyle.protyle?.toolbar) {
                                protyle.protyle.toolbar.range = range;
                            }
                            const selection = window.getSelection();
                            if (selection) {
                                selection.removeAllRanges();
                                selection.addRange(range);
                            }
                        }
                    }
                } catch (error) {
                    console.log(`[${this.name}] remove slash command failed:`, error);
                }
                this.openDialog();
            },
        }];

        this.addCommand({
            langKey: "formulaToTikZ",
            callback: () => {
                this.openDialog();
            },
        });
    }

    onunload() {
        this.closeDialog();
        this.protyleSlash = [];
    }

    private closeDialog() {
        if (this.copyTimer !== null) {
            clearTimeout(this.copyTimer);
            this.copyTimer = null;
        }
        const dialog = this.dialog;
        this.dialog = null;
        if (dialog) {
            try {
                dialog.destroy();
            } catch (error) {
                console.log(`[${this.name}] close dialog failed:`, error);
            }
        }
    }

    private openDialog() {
        this.closeDialog();

        const i18n = this.i18n;
        const defaults = DEFAULT_GRAPH_OPTIONS;
        const content = `
<div class="b3-dialog__content f2t-content">
<div class="f2t-root">
  <div class="f2t-layout">
    <section class="f2t-panel f2t-panel--controls">
      <div class="f2t-panel-title">${i18n.globalOptionsLabel}</div>
      <div class="f2t-global-options">
        <div class="f2t-bounds">
          <fieldset class="f2t-fieldset">
            <legend>${i18n.domainLabel}</legend>
            <div class="f2t-pair">
              <label class="f2t-mini-field">
                <span>${i18n.minLabel}</span>
                <input class="b3-text-field f2t-number" type="number" step="any" data-f2t="xMin" value="${defaults.xMin}">
              </label>
              <label class="f2t-mini-field">
                <span>${i18n.maxLabel}</span>
                <input class="b3-text-field f2t-number" type="number" step="any" data-f2t="xMax" value="${defaults.xMax}">
              </label>
            </div>
          </fieldset>
          <fieldset class="f2t-fieldset">
            <legend>${i18n.rangeLabel}</legend>
            <div class="f2t-pair">
              <label class="f2t-mini-field">
                <span>${i18n.minLabel}</span>
                <input class="b3-text-field f2t-number" type="number" step="any" data-f2t="yMin" value="${defaults.yMin}">
              </label>
              <label class="f2t-mini-field">
                <span>${i18n.maxLabel}</span>
                <input class="b3-text-field f2t-number" type="number" step="any" data-f2t="yMax" value="${defaults.yMax}">
              </label>
            </div>
          </fieldset>
        </div>
        <div class="f2t-global-foot">
          <div class="f2t-checks f2t-checks--row">
            <label class="f2t-check">
              <input type="checkbox" data-f2t="showAxisNumbers" checked>
              <span>${i18n.showAxisNumbersLabel}</span>
            </label>
            <label class="f2t-check">
              <input type="checkbox" data-f2t="showReferenceLines" checked>
              <span>${i18n.showReferenceLinesLabel}</span>
            </label>
          </div>
          <button type="button" class="b3-button b3-button--outline f2t-dark-color" data-f2t="invertColor"
            aria-pressed="false" title="${i18n.invertColorTip}">${i18n.invertColorLabel}</button>
        </div>
      </div>
      <div class="f2t-message" data-f2t="message" role="status" aria-live="polite"></div>
      <div class="f2t-formulas" data-f2t="formulas"></div>
    </section>
    <section class="f2t-panel f2t-panel--output">
      <div class="f2t-output-header">
        <span class="f2t-label">${i18n.outputLabel}</span>
        <button type="button" class="b3-button b3-button--outline f2t-copy" data-f2t="copy">${i18n.copy}</button>
      </div>
      <pre class="f2t-output" tabindex="0"><code data-f2t="output"></code></pre>
    </section>
  </div>
</div>
</div>`;

        const dialog = new Dialog({
            title: i18n.dialogTitle,
            content,
            width: this.isMobile ? "94vw" : "1080px",
            height: this.isMobile ? "86vh" : "760px",
            destroyCallback: () => {
                if (this.dialog === dialog) {
                    this.dialog = null;
                    if (this.copyTimer !== null) {
                        clearTimeout(this.copyTimer);
                        this.copyTimer = null;
                    }
                }
            },
        });
        this.dialog = dialog;

        const root = dialog.element;
        const query = <T extends Element>(name: string): T => {
            const element = root.querySelector(`[data-f2t="${name}"]`);
            if (!element) {
                throw new Error(`Missing dialog element: ${name}`);
            }
            return element as T;
        };
        const messageElement = query<HTMLElement>("message");
        const outputElement = query<HTMLElement>("output");
        const copyButton = query<HTMLButtonElement>("copy");
        const invertColorButton = query<HTMLButtonElement>("invertColor");
        const xMinInput = query<HTMLInputElement>("xMin");
        const xMaxInput = query<HTMLInputElement>("xMax");
        const yMinInput = query<HTMLInputElement>("yMin");
        const yMaxInput = query<HTMLInputElement>("yMax");
        const showAxisNumbersInput = query<HTMLInputElement>("showAxisNumbers");
        const showReferenceLinesInput = query<HTMLInputElement>("showReferenceLines");
        const formulaContainer = query<HTMLElement>("formulas");

        const sections: FormulaSectionRefs[] = [];
        let invertForDarkMode = false;
        let sectionId = 0;

        const setMessage = (text: string, kind?: "error" | "warning" | "hint") => {
            messageElement.textContent = text;
            messageElement.className = kind ? `f2t-message f2t-message--${kind}` : "f2t-message";
        };

        const update = () => {
            invertColorButton.classList.toggle("is-active", invertForDarkMode);
            invertColorButton.setAttribute("aria-pressed", invertForDarkMode ? "true" : "false");
            let hasFormula = false;
            const formulas = sections.map(section => {
                const selectedColor = section.colorInput.value;
                const effectiveColor = invertForDarkMode ? invertHexColor(selectedColor) : selectedColor;
                section.colorValue.textContent = effectiveColor.toUpperCase();
                section.colorValue.title = invertForDarkMode
                    ? `${selectedColor.toUpperCase()} -> ${effectiveColor.toUpperCase()}`
                    : effectiveColor.toUpperCase();
                const formula = section.formulaInput.value;
                if (formula.trim()) {
                    hasFormula = true;
                }
                return {
                    formula,
                    color: effectiveColor,
                    showFormula: section.showFormulaInput.checked,
                    strokeStyle: section.strokeStyle,
                };
            });
            if (!hasFormula) {
                outputElement.textContent = "";
                copyButton.disabled = true;
                setMessage(i18n.formulaEmptyHint, "hint");
                return;
            }
            const result = convertFormulasToTikZ({
                formulas,
                xMin: xMinInput.valueAsNumber,
                xMax: xMaxInput.valueAsNumber,
                yMin: yMinInput.valueAsNumber,
                yMax: yMaxInput.valueAsNumber,
                showAxisNumbers: showAxisNumbersInput.checked,
                showReferenceLines: showReferenceLinesInput.checked,
            });
            if ("error" in result) {
                outputElement.textContent = "";
                copyButton.disabled = true;
                setMessage(result.error, "error");
                return;
            }
            outputElement.textContent = result.tikz;
            copyButton.disabled = false;
            setMessage(result.warning || "", result.warning ? "warning" : undefined);
        };

        const refreshSections = () => {
            const atMax = sections.length >= MAX_FORMULAS;
            const maxMessage = i18n.maxFormulasReached.replace("${max}", String(MAX_FORMULAS));
            sections.forEach((section, index) => {
                section.titleElement.textContent = i18n.formulaSectionTitle.replace("${number}", String(index + 1));
                section.removeButton.style.display = sections.length > 1 ? "" : "none";
                section.removeButton.disabled = sections.length <= 1;
                section.addRow.style.display = index === sections.length - 1 ? "" : "none";
                section.addButton.disabled = atMax;
                section.addButton.title = atMax ? maxMessage : "";
            });
        };

        function pickNextColor(): string {
            const used = sections.map(section => section.colorInput.value.toLowerCase());
            const available = DEFAULT_FORMULA_COLORS.find(color => used.indexOf(color.toLowerCase()) < 0);
            if (available) {
                return available;
            }
            return DEFAULT_FORMULA_COLORS[sections.length % DEFAULT_FORMULA_COLORS.length];
        }

        function removeFormulaSection(section: FormulaSectionRefs) {
            if (sections.length <= 1) {
                return;
            }
            const index = sections.indexOf(section);
            if (index < 0) {
                return;
            }
            section.block.remove();
            sections.splice(index, 1);
            refreshSections();
            update();
            const nextSection = sections[Math.min(index, sections.length - 1)];
            if (nextSection) {
                nextSection.formulaInput.focus();
            }
        }

        function createFormulaSection(initial: { color: string; showFormula: boolean; formula: string; }): FormulaSectionRefs {
            const id = ++sectionId;
            const strokeButtonsHtml = STROKE_OPTIONS.map(option => {
                const dash = option.dashArray ? ` stroke-dasharray="${option.dashArray}"` : "";
                const label = i18n[option.labelKey];
                return `<button type="button" class="f2t-stroke-option" data-stroke="${option.value}" role="radio"
  aria-checked="false" aria-label="${label}" title="${label}">
  <svg class="f2t-stroke-icon" viewBox="0 0 120 20" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <line x1="4" y1="10" x2="116" y2="10" stroke="currentColor" stroke-width="4"${dash}></line>
  </svg>
</button>`;
            }).join("");
            const block = document.createElement("div");
            block.className = "f2t-formula-block";
            block.innerHTML = `
<div class="f2t-formula-section">
  <div class="f2t-section-header">
    <span class="f2t-section-title"></span>
    <button type="button" class="b3-button b3-button--outline f2t-section-remove">${i18n.remove}</button>
  </div>
  <div class="f2t-field">
    <label class="f2t-label" for="f2t-formula-${id}">${i18n.formulaLabel}</label>
    <textarea id="f2t-formula-${id}" class="b3-text-field f2t-formula" spellcheck="false" autocomplete="off"
      placeholder="${i18n.formulaPlaceholder}"></textarea>
  </div>
  <div class="f2t-formula-options">
    <div class="f2t-color-row">
      <label class="f2t-label" for="f2t-color-${id}">${i18n.lineColorLabel}</label>
      <input id="f2t-color-${id}" class="f2t-color-input" type="color" value="${initial.color}">
      <code class="f2t-color-value"></code>
    </div>
    <div class="f2t-stroke-field">
      <span class="f2t-label">${i18n.strokeStyleLabel}</span>
      <div class="f2t-stroke-picker" role="radiogroup" aria-label="${i18n.strokeStyleLabel}">${strokeButtonsHtml}</div>
    </div>
    <label class="f2t-check">
      <input type="checkbox" ${initial.showFormula ? "checked" : ""}>
      <span>${i18n.showFormulaLabel}</span>
    </label>
  </div>
</div>
<div class="f2t-add-row">
  <button type="button" class="b3-button b3-button--outline f2t-add-another">${i18n.addAnother}</button>
</div>`;

            const section = block.querySelector(".f2t-formula-section") as HTMLElement;
            const titleElement = block.querySelector(".f2t-section-title") as HTMLElement;
            const removeButton = block.querySelector(".f2t-section-remove") as HTMLButtonElement;
            const formulaInput = block.querySelector("textarea") as HTMLTextAreaElement;
            const colorInput = block.querySelector("input[type=color]") as HTMLInputElement;
            const colorValue = block.querySelector(".f2t-color-value") as HTMLElement;
            const strokePicker = block.querySelector(".f2t-stroke-picker") as HTMLElement;
            const strokeButtons = Array.from(strokePicker.querySelectorAll(".f2t-stroke-option")) as HTMLButtonElement[];
            const showFormulaInput = block.querySelector(".f2t-check input") as HTMLInputElement;
            const addRow = block.querySelector(".f2t-add-row") as HTMLElement;
            const addButton = block.querySelector(".f2t-add-another") as HTMLButtonElement;
            formulaInput.value = initial.formula;
            const refs: FormulaSectionRefs = {
                block,
                section,
                titleElement,
                removeButton,
                formulaInput,
                colorInput,
                colorValue,
                strokeStyle: "solid",
                strokeButtons,
                showFormulaInput,
                addRow,
                addButton,
            };

            const setStrokeStyle = (style: StrokeStyle) => {
                refs.strokeStyle = style;
                for (const button of strokeButtons) {
                    const active = button.dataset.stroke === style;
                    button.classList.toggle("is-active", active);
                    button.setAttribute("aria-checked", active ? "true" : "false");
                }
            };
            for (const button of strokeButtons) {
                button.addEventListener("click", () => {
                    setStrokeStyle(button.dataset.stroke as StrokeStyle);
                    update();
                });
            }
            setStrokeStyle("solid");
            formulaInput.addEventListener("input", update);
            colorInput.addEventListener("input", update);
            colorInput.addEventListener("change", update);
            showFormulaInput.addEventListener("input", update);
            showFormulaInput.addEventListener("change", update);
            addButton.addEventListener("click", () => {
                addFormulaSection();
            });
            removeButton.addEventListener("click", () => {
                removeFormulaSection(refs);
            });
            return refs;
        }

        function addFormulaSection() {
            if (sections.length >= MAX_FORMULAS) {
                return;
            }
            const section = createFormulaSection({
                color: pickNextColor(),
                showFormula: true,
                formula: "",
            });
            formulaContainer.appendChild(section.block);
            sections.push(section);
            refreshSections();
            update();
            section.formulaInput.focus();
        }

        const globalInputs: HTMLInputElement[] = [
            xMinInput, xMaxInput, yMinInput, yMaxInput,
            showAxisNumbersInput, showReferenceLinesInput,
        ];
        for (const input of globalInputs) {
            input.addEventListener("input", update);
            input.addEventListener("change", update);
        }
        invertColorButton.addEventListener("click", () => {
            invertForDarkMode = !invertForDarkMode;
            update();
        });

        copyButton.addEventListener("click", async () => {
            const text = outputElement.textContent || "";
            if (!text) {
                return;
            }
            let copied = false;
            try {
                if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
                    await navigator.clipboard.writeText(text);
                    copied = true;
                }
            } catch (error) {
                console.log(`[${this.name}] clipboard write failed:`, error);
            }
            if (!copied) {
                const temporary = document.createElement("textarea");
                temporary.value = text;
                temporary.style.position = "fixed";
                temporary.style.opacity = "0";
                document.body.appendChild(temporary);
                temporary.select();
                try {
                    copied = document.execCommand("copy");
                } catch (error) {
                    console.log(`[${this.name}] clipboard fallback failed:`, error);
                }
                temporary.remove();
            }
            if (!copied) {
                showMessage(i18n.copyFailed);
                return;
            }
            copyButton.textContent = i18n.copied;
            if (this.copyTimer !== null) {
                clearTimeout(this.copyTimer);
            }
            this.copyTimer = setTimeout(() => {
                this.copyTimer = null;
                if (copyButton.isConnected) {
                    copyButton.textContent = i18n.copy;
                }
            }, 1500);
        });

        addFormulaSection();
    }
}
