import {
    Dialog,
    Plugin,
    Protyle,
    getFrontend,
    showMessage,
} from "siyuan";
import {
    DEFAULT_GRAPH_OPTIONS,
    convertFormulaToTikZ,
    invertHexColor,
} from "./formula";
import "./index.scss";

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

        const defaults = DEFAULT_GRAPH_OPTIONS;
        const content = `
<div class="b3-dialog__content f2t-content">
<div class="f2t-root">
  <div class="f2t-layout">
    <section class="f2t-panel f2t-panel--controls">
      <div class="f2t-field">
        <label class="f2t-label" for="f2t-formula">${this.i18n.formulaLabel}</label>
        <textarea id="f2t-formula" class="b3-text-field f2t-formula" spellcheck="false" autocomplete="off"
          placeholder="${this.i18n.formulaPlaceholder}"></textarea>
      </div>
      <div class="f2t-message" data-f2t="message" role="status" aria-live="polite"></div>
      <div class="f2t-options">
        <div class="f2t-bounds">
          <fieldset class="f2t-fieldset">
            <legend>${this.i18n.domainLabel}</legend>
            <div class="f2t-pair">
              <label class="f2t-mini-field">
                <span>${this.i18n.minLabel}</span>
                <input class="b3-text-field f2t-number" type="number" step="any" data-f2t="xMin" value="${defaults.xMin}">
              </label>
              <label class="f2t-mini-field">
                <span>${this.i18n.maxLabel}</span>
                <input class="b3-text-field f2t-number" type="number" step="any" data-f2t="xMax" value="${defaults.xMax}">
              </label>
            </div>
          </fieldset>
          <fieldset class="f2t-fieldset">
            <legend>${this.i18n.rangeLabel}</legend>
            <div class="f2t-pair">
              <label class="f2t-mini-field">
                <span>${this.i18n.minLabel}</span>
                <input class="b3-text-field f2t-number" type="number" step="any" data-f2t="yMin" value="${defaults.yMin}">
              </label>
              <label class="f2t-mini-field">
                <span>${this.i18n.maxLabel}</span>
                <input class="b3-text-field f2t-number" type="number" step="any" data-f2t="yMax" value="${defaults.yMax}">
              </label>
            </div>
          </fieldset>
        </div>
        <div class="f2t-color-row">
          <label class="f2t-label" for="f2t-color">${this.i18n.lineColorLabel}</label>
          <input id="f2t-color" class="f2t-color-input" type="color" data-f2t="color" value="${defaults.color}">
          <code class="f2t-color-value" data-f2t="colorValue">${defaults.color.toUpperCase()}</code>
          <button type="button" class="b3-button b3-button--outline f2t-dark-color" data-f2t="invertColor"
            aria-pressed="false" title="${this.i18n.invertColorTip}">${this.i18n.invertColorLabel}</button>
        </div>
        <div class="f2t-checks">
          <label class="f2t-check">
            <input type="checkbox" data-f2t="showAxisNumbers" checked>
            <span>${this.i18n.showAxisNumbersLabel}</span>
          </label>
          <label class="f2t-check">
            <input type="checkbox" data-f2t="showReferenceLines" checked>
            <span>${this.i18n.showReferenceLinesLabel}</span>
          </label>
          <label class="f2t-check">
            <input type="checkbox" data-f2t="showFormula" checked>
            <span>${this.i18n.showFormulaLabel}</span>
          </label>
        </div>
      </div>
    </section>
    <section class="f2t-panel f2t-panel--output">
      <div class="f2t-output-header">
        <span class="f2t-label">${this.i18n.outputLabel}</span>
        <button type="button" class="b3-button b3-button--outline f2t-copy" data-f2t="copy">${this.i18n.copy}</button>
      </div>
      <pre class="f2t-output" tabindex="0"><code data-f2t="output"></code></pre>
    </section>
  </div>
</div>
</div>`;

        const dialog = new Dialog({
            title: this.i18n.dialogTitle,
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
        const formulaInput = root.querySelector<HTMLTextAreaElement>("#f2t-formula");
        const messageElement = query<HTMLElement>("message");
        const outputElement = query<HTMLElement>("output");
        const copyButton = query<HTMLButtonElement>("copy");
        const colorInput = query<HTMLInputElement>("color");
        const colorValue = query<HTMLElement>("colorValue");
        const invertColorButton = query<HTMLButtonElement>("invertColor");
        const xMinInput = query<HTMLInputElement>("xMin");
        const xMaxInput = query<HTMLInputElement>("xMax");
        const yMinInput = query<HTMLInputElement>("yMin");
        const yMaxInput = query<HTMLInputElement>("yMax");
        const showAxisNumbersInput = query<HTMLInputElement>("showAxisNumbers");
        const showReferenceLinesInput = query<HTMLInputElement>("showReferenceLines");
        const showFormulaInput = query<HTMLInputElement>("showFormula");

        let invertForDarkMode = false;

        const setMessage = (text: string, kind?: "error" | "warning" | "hint") => {
            messageElement.textContent = text;
            messageElement.className = kind ? `f2t-message f2t-message--${kind}` : "f2t-message";
        };

        const update = () => {
            const selectedColor = colorInput.value;
            const effectiveColor = invertForDarkMode ? invertHexColor(selectedColor) : selectedColor;
            colorValue.textContent = effectiveColor.toUpperCase();
            colorValue.title = invertForDarkMode
                ? `${selectedColor.toUpperCase()} -> ${effectiveColor.toUpperCase()}`
                : effectiveColor.toUpperCase();
            invertColorButton.classList.toggle("is-active", invertForDarkMode);
            invertColorButton.setAttribute("aria-pressed", invertForDarkMode ? "true" : "false");
            const formula = formulaInput ? formulaInput.value : "";
            if (!formula.trim()) {
                outputElement.textContent = "";
                copyButton.disabled = true;
                setMessage(this.i18n.formulaEmptyHint, "hint");
                return;
            }
            const result = convertFormulaToTikZ({
                formula,
                xMin: xMinInput.valueAsNumber,
                xMax: xMaxInput.valueAsNumber,
                yMin: yMinInput.valueAsNumber,
                yMax: yMaxInput.valueAsNumber,
                color: effectiveColor,
                showAxisNumbers: showAxisNumbersInput.checked,
                showReferenceLines: showReferenceLinesInput.checked,
                showFormula: showFormulaInput.checked,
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

        const inputs: HTMLInputElement[] = [
            xMinInput, xMaxInput, yMinInput, yMaxInput,
            colorInput, showAxisNumbersInput, showReferenceLinesInput, showFormulaInput,
        ];
        for (const input of inputs) {
            input.addEventListener("input", update);
            input.addEventListener("change", update);
        }
        if (formulaInput) {
            formulaInput.addEventListener("input", update);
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
                showMessage(this.i18n.copyFailed);
                return;
            }
            copyButton.textContent = this.i18n.copied;
            if (this.copyTimer !== null) {
                clearTimeout(this.copyTimer);
            }
            this.copyTimer = setTimeout(() => {
                this.copyTimer = null;
                if (copyButton.isConnected) {
                    copyButton.textContent = this.i18n.copy;
                }
            }, 1500);
        });

        update();
        if (formulaInput) {
            formulaInput.focus();
        }
    }
}
