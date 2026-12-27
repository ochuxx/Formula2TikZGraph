import {
    Dialog,
    Plugin,
    Protyle,
    getActiveEditor,
    getFrontend,
    showMessage,
} from "siyuan";
import {
    DEFAULT_FORMULA_COLORS,
    DEFAULT_GRAPH_OPTIONS,
    DEFAULT_LINE_WIDTH,
    DEFAULT_STROKE_STYLE,
    MAX_FORMULAS,
    MAX_LINE_WIDTH,
    MIN_LINE_WIDTH,
    convertFormulasToTikZ,
    invertHexColor,
    normalizeLineWidth,
} from "./formula";
import type {StrokeStyle} from "./formula";
import "./index.scss";

const GRAPH_STATE_STORAGE = "formula2tikz-state";
const GRAPH_STATE_VERSION = 3;
const STATE_SAVE_DELAY = 300;
const VALID_STROKE_STYLES: StrokeStyle[] = ["solid", "long-dash", "short-dash", "mixed-dash"];
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

function normalizeHexColor(value: string): string | null {
    let raw = (value || "").trim();
    if (raw.charAt(0) === "#") {
        raw = raw.slice(1);
    }
    if (/^[0-9a-fA-F]{3}$/.test(raw)) {
        raw = raw.split("").map(char => char + char).join("");
    }
    if (!/^[0-9a-fA-F]{6}$/.test(raw)) {
        return null;
    }
    return `#${raw.toLowerCase()}`;
}

interface StoredFormulaSection {
    formula: string;
    color: string;
    showFormula: boolean;
    strokeStyle: StrokeStyle;
    lineWidth: number;
    hidden: boolean;
}

interface StoredGraphState {
    version: number;
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
    showAxisNumbers: boolean;
    showReferenceLines: boolean;
    invertForDarkMode: boolean;
    formulas: StoredFormulaSection[];
}

function createDefaultState(): StoredGraphState {
    return {
        version: GRAPH_STATE_VERSION,
        xMin: DEFAULT_GRAPH_OPTIONS.xMin,
        xMax: DEFAULT_GRAPH_OPTIONS.xMax,
        yMin: DEFAULT_GRAPH_OPTIONS.yMin,
        yMax: DEFAULT_GRAPH_OPTIONS.yMax,
        showAxisNumbers: DEFAULT_GRAPH_OPTIONS.showAxisNumbers,
        showReferenceLines: DEFAULT_GRAPH_OPTIONS.showReferenceLines,
        invertForDarkMode: true,
        formulas: [{
            formula: "",
            color: DEFAULT_FORMULA_COLORS[0],
            showFormula: DEFAULT_GRAPH_OPTIONS.showFormula,
            strokeStyle: DEFAULT_STROKE_STYLE,
            lineWidth: DEFAULT_LINE_WIDTH,
            hidden: false,
        }],
    };
}

function normalizeStoredState(raw: unknown): StoredGraphState {
    const defaults = createDefaultState();
    let source: Record<string, unknown> = {};
    if (typeof raw === "string" && raw.trim()) {
        try {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === "object") {
                source = parsed as Record<string, unknown>;
            }
        } catch (error) {
            source = {};
        }
    } else if (raw && typeof raw === "object") {
        source = raw as Record<string, unknown>;
    }
    const readNumber = (key: string, fallback: number): number => {
        const value = source[key];
        return typeof value === "number" && Number.isFinite(value) ? value : fallback;
    };
    const readBoolean = (key: string, fallback: boolean): boolean => {
        const value = source[key];
        return typeof value === "boolean" ? value : fallback;
    };
    const savedVersion = readNumber("version", 0);
    let xMin = readNumber("xMin", defaults.xMin);
    let xMax = readNumber("xMax", defaults.xMax);
    let yMin = readNumber("yMin", defaults.yMin);
    let yMax = readNumber("yMax", defaults.yMax);
    if (xMin >= xMax) {
        xMin = defaults.xMin;
        xMax = defaults.xMax;
    }
    if (yMin >= yMax) {
        yMin = defaults.yMin;
        yMax = defaults.yMax;
    }
    const rawFormulas = Array.isArray(source.formulas) ? source.formulas : [];
    const formulas: StoredFormulaSection[] = [];
    for (let index = 0; index < rawFormulas.length && formulas.length < MAX_FORMULAS; index++) {
        const entry = rawFormulas[index];
        const item = entry && typeof entry === "object" ? entry as Record<string, unknown> : {};
        const formula = typeof item.formula === "string" ? item.formula : "";
        const colorValue = typeof item.color === "string" ? item.color.trim() : "";
        const normalizedColor = normalizeHexColor(colorValue);
        const color = normalizedColor && HEX_COLOR_PATTERN.test(normalizedColor)
            ? normalizedColor
            : DEFAULT_FORMULA_COLORS[formulas.length % DEFAULT_FORMULA_COLORS.length];
        const strokeStyle = typeof item.strokeStyle === "string" &&
                VALID_STROKE_STYLES.indexOf(item.strokeStyle as StrokeStyle) >= 0
            ? item.strokeStyle as StrokeStyle
            : DEFAULT_STROKE_STYLE;
        formulas.push({
            formula,
            color,
            showFormula: typeof item.showFormula === "boolean" ? item.showFormula : defaults.formulas[0].showFormula,
            strokeStyle,
            lineWidth: normalizeLineWidth(item.lineWidth, DEFAULT_LINE_WIDTH),
            hidden: typeof item.hidden === "boolean" ? item.hidden : false,
        });
    }
    if (formulas.length === 0) {
        formulas.push({...defaults.formulas[0]});
    }
    return {
        version: GRAPH_STATE_VERSION,
        xMin,
        xMax,
        yMin,
        yMax,
        showAxisNumbers: readBoolean("showAxisNumbers", defaults.showAxisNumbers),
        showReferenceLines: readBoolean("showReferenceLines", defaults.showReferenceLines),
        invertForDarkMode: savedVersion >= GRAPH_STATE_VERSION
            ? readBoolean("invertForDarkMode", defaults.invertForDarkMode)
            : defaults.invertForDarkMode,
        formulas,
    };
}

interface FormulaSectionRefs {
    block: HTMLDivElement;
    section: HTMLElement;
    titleElement: HTMLElement;
    dragHandle: HTMLElement;
    removeButton: HTMLButtonElement;
    visibilityButton: HTMLButtonElement;
    formulaInput: HTMLTextAreaElement;
    colorInput: HTMLInputElement;
    hexColorInput: HTMLInputElement;
    strokeStyle: StrokeStyle;
    strokeButtons: HTMLButtonElement[];
    lineWidth: number;
    lineWidthRange: HTMLInputElement;
    lineWidthNumber: HTMLInputElement;
    showFormulaInput: HTMLInputElement;
    hidden: boolean;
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
    private compileTimer: ReturnType<typeof setTimeout> | null = null;
    private compileBlockId: string | null = null;
    private isMobile = false;
    private disposed = false;
    private state: StoredGraphState | null = null;
    private stateLoadPromise: Promise<StoredGraphState> | null = null;
    private pendingState: StoredGraphState | null = null;
    private stateSaveTimer: ReturnType<typeof setTimeout> | null = null;
    private stateSavePromise: Promise<void> = Promise.resolve();

    onload() {
        this.disposed = false;
        const frontend = getFrontend();
        this.isMobile = frontend === "mobile" || frontend === "browser-mobile";
        if (window.siyuan.config.readonly || window.siyuan.isPublish) {
            return;
        }

        const title = this.i18n.formulaToTikZ;
        this.protyleSlash = [{
            filter: ["formtotikz", "formula to tikz", "formula2tikz", "tikz graph", title.toLowerCase()],
            html: `<div class="b3-list-item__first f2t-slash-item">
    <svg class="b3-list-item__graphic"><use xlink:href="#iconMath"></use></svg>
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
                void this.openDialog(nodeElement?.dataset?.nodeId || null);
            },
        }];

        this.addCommand({
            langKey: "formulaToTikZ",
            callback: () => {
                void this.openDialog(this.findActiveBlockId());
            },
        });
    }

    async onunload() {
        this.disposed = true;
        const savePromise = this.flushStateSave();
        this.closeDialog();
        this.protyleSlash = [];
        await savePromise;
    }

    private async ensureStateLoaded(): Promise<StoredGraphState> {
        if (this.state) {
            return this.state;
        }
        if (!this.stateLoadPromise) {
            this.stateLoadPromise = this.loadStoredState();
        }
        return this.stateLoadPromise;
    }

    private async loadStoredState(): Promise<StoredGraphState> {
        let raw: unknown = null;
        try {
            raw = await this.loadData(GRAPH_STATE_STORAGE);
        } catch (error) {
            console.log(`[${this.name}] load state failed:`, error);
        }
        const state = normalizeStoredState(raw);
        this.state = state;
        return state;
    }

    private queueStateSave(state: StoredGraphState): void {
        this.state = state;
        this.pendingState = state;
        if (this.stateSaveTimer !== null) {
            clearTimeout(this.stateSaveTimer);
        }
        this.stateSaveTimer = setTimeout(() => {
            this.stateSaveTimer = null;
            void this.flushStateSave();
        }, STATE_SAVE_DELAY);
    }

    private flushStateSave(): Promise<void> {
        if (this.stateSaveTimer !== null) {
            clearTimeout(this.stateSaveTimer);
            this.stateSaveTimer = null;
        }
        const state = this.pendingState;
        if (state) {
            this.pendingState = null;
            this.stateSavePromise = this.stateSavePromise.then(() => this.saveState(state));
        }
        return this.stateSavePromise;
    }

    private async saveState(state: StoredGraphState): Promise<void> {
        try {
            const response = await this.saveData(GRAPH_STATE_STORAGE, state);
            if (response && typeof response === "object" && "code" in response && response.code !== 0) {
                console.log(`[${this.name}] save state failed:`, response);
            }
        } catch (error) {
            console.log(`[${this.name}] save state failed:`, error);
        }
    }

    private findActiveBlockId(): string | null {
        try {
            const activeEditor = getActiveEditor();
            const protyle = activeEditor?.protyle;
            if (protyle) {
                const rootId = protyle.block?.rootID || protyle.block?.id;
                const resolveBlock = (element: Element | null): string | null => {
                    const block = element?.closest?.("[data-node-id]") as HTMLElement | null;
                    const nodeId = block?.dataset?.nodeId;
                    if (!nodeId || nodeId === rootId) {
                        return null;
                    }
                    return nodeId;
                };
                const range = protyle.toolbar?.range;
                if (range?.startContainer) {
                    const node = range.startContainer;
                    const element = node.nodeType === 1 ? node as Element : node.parentElement;
                    const blockId = resolveBlock(element);
                    if (blockId) {
                        return blockId;
                    }
                }
                if (protyle.selectElement) {
                    const blockId = protyle.selectElement.dataset?.nodeId || resolveBlock(protyle.selectElement);
                    if (blockId && blockId !== rootId) {
                        return blockId;
                    }
                }
                const selection = window.getSelection();
                if (selection?.anchorNode) {
                    const node = selection.anchorNode;
                    const element = node.nodeType === 1 ? node as Element : node.parentElement;
                    const blockId = resolveBlock(element);
                    if (blockId) {
                        return blockId;
                    }
                }
                const selected = protyle.wysiwyg?.element?.querySelector(
                    "[data-node-id].protyle-wysiwyg--select",
                ) as HTMLElement | null;
                if (selected?.dataset?.nodeId && selected.dataset.nodeId !== rootId) {
                    return selected.dataset.nodeId;
                }
            }
        } catch (error) {
            console.log(`[${this.name}] find active block failed:`, error);
        }
        return null;
    }

    private closeDialog() {
        if (this.copyTimer !== null) {
            clearTimeout(this.copyTimer);
            this.copyTimer = null;
        }
        if (this.compileTimer !== null) {
            clearTimeout(this.compileTimer);
            this.compileTimer = null;
        }
        void this.flushStateSave();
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

    private async openDialog(blockId?: string | null) {
        this.compileBlockId = blockId || this.findActiveBlockId();
        const state = await this.ensureStateLoaded();
        if (this.disposed) {
            return;
        }
        this.closeDialog();

        const i18n = this.i18n;
        const pluginName = this.name;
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
                <input class="b3-text-field f2t-number" type="number" step="any" data-f2t="xMin" value="${state.xMin}">
              </label>
              <label class="f2t-mini-field">
                <span>${i18n.maxLabel}</span>
                <input class="b3-text-field f2t-number" type="number" step="any" data-f2t="xMax" value="${state.xMax}">
              </label>
            </div>
          </fieldset>
          <fieldset class="f2t-fieldset">
            <legend>${i18n.rangeLabel}</legend>
            <div class="f2t-pair">
              <label class="f2t-mini-field">
                <span>${i18n.minLabel}</span>
                <input class="b3-text-field f2t-number" type="number" step="any" data-f2t="yMin" value="${state.yMin}">
              </label>
              <label class="f2t-mini-field">
                <span>${i18n.maxLabel}</span>
                <input class="b3-text-field f2t-number" type="number" step="any" data-f2t="yMax" value="${state.yMax}">
              </label>
            </div>
          </fieldset>
        </div>
        <div class="f2t-global-foot">
          <div class="f2t-checks f2t-checks--row">
            <label class="f2t-check">
              <input type="checkbox" data-f2t="showAxisNumbers" ${state.showAxisNumbers ? "checked" : ""}>
              <span>${i18n.showAxisNumbersLabel}</span>
            </label>
            <label class="f2t-check">
              <input type="checkbox" data-f2t="showReferenceLines" ${state.showReferenceLines ? "checked" : ""}>
              <span>${i18n.showReferenceLinesLabel}</span>
            </label>
          </div>
          <button type="button" class="b3-button b3-button--outline f2t-dark-color" data-f2t="invertColor"
            aria-pressed="${state.invertForDarkMode ? "true" : "false"}"
            title="${i18n.invertColorTip}">${i18n.invertColorLabel}</button>
        </div>
      </div>
      <div class="f2t-message" data-f2t="message" role="status" aria-live="polite"></div>
      <div class="f2t-formulas" data-f2t="formulas"></div>
    </section>
    <section class="f2t-panel f2t-panel--output">
      <div class="f2t-output-header">
        <span class="f2t-label">${i18n.outputLabel}</span>
        <div class="f2t-output-actions">
          <button type="button" class="b3-button b3-button--outline f2t-copy" data-f2t="copy">${i18n.copy}</button>
          <button type="button" class="b3-button f2t-compile" data-f2t="compile">${i18n.compile}</button>
        </div>
      </div>
      <pre class="f2t-output" tabindex="0"><code data-f2t="output"></code></pre>
      <div class="f2t-preview" data-f2t="preview" hidden>
        <div class="f2t-preview-title">${i18n.previewLabel}</div>
        <div class="f2t-preview-canvas" data-f2t="previewCanvas"></div>
      </div>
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
                    if (this.compileTimer !== null) {
                        clearTimeout(this.compileTimer);
                        this.compileTimer = null;
                    }
                }
                void this.flushStateSave();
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
        const previewElement = query<HTMLElement>("preview");
        const previewCanvas = query<HTMLElement>("previewCanvas");
        const copyButton = query<HTMLButtonElement>("copy");
        const compileButton = query<HTMLButtonElement>("compile");
        const invertColorButton = query<HTMLButtonElement>("invertColor");
        const xMinInput = query<HTMLInputElement>("xMin");
        const xMaxInput = query<HTMLInputElement>("xMax");
        const yMinInput = query<HTMLInputElement>("yMin");
        const yMaxInput = query<HTMLInputElement>("yMax");
        const showAxisNumbersInput = query<HTMLInputElement>("showAxisNumbers");
        const showReferenceLinesInput = query<HTMLInputElement>("showReferenceLines");
        const formulaContainer = query<HTMLElement>("formulas");

        const sections: FormulaSectionRefs[] = [];
        let invertForDarkMode = state.invertForDarkMode;
        let latestState = state;
        let sectionId = 0;

        const setMessage = (text: string, kind?: "error" | "warning" | "hint") => {
            messageElement.textContent = text;
            messageElement.className = kind ? `f2t-message f2t-message--${kind}` : "f2t-message";
        };

        const readBound = (input: HTMLInputElement, fallback: number): number => {
            const value = input.valueAsNumber;
            return Number.isFinite(value) ? value : fallback;
        };
        const captureState = (): StoredGraphState => {
            let xMin = readBound(xMinInput, latestState.xMin);
            let xMax = readBound(xMaxInput, latestState.xMax);
            let yMin = readBound(yMinInput, latestState.yMin);
            let yMax = readBound(yMaxInput, latestState.yMax);
            if (xMin >= xMax) {
                xMin = latestState.xMin;
                xMax = latestState.xMax;
            }
            if (yMin >= yMax) {
                yMin = latestState.yMin;
                yMax = latestState.yMax;
            }
            return {
                version: GRAPH_STATE_VERSION,
                xMin,
                xMax,
                yMin,
                yMax,
                showAxisNumbers: showAxisNumbersInput.checked,
                showReferenceLines: showReferenceLinesInput.checked,
                invertForDarkMode,
                formulas: sections.map(section => ({
                    formula: section.formulaInput.value,
                    color: section.colorInput.value,
                    showFormula: section.showFormulaInput.checked,
                    strokeStyle: section.strokeStyle,
                    lineWidth: section.lineWidth,
                    hidden: section.hidden,
                })),
            };
        };

        const updateVisibilityButton = (section: FormulaSectionRefs) => {
            section.block.classList.toggle("is-section-hidden", section.hidden);
            section.visibilityButton.classList.toggle("is-hidden", section.hidden);
            section.visibilityButton.setAttribute("aria-pressed", section.hidden ? "false" : "true");
            const label = section.hidden ? i18n.showSection : i18n.hideSection;
            section.visibilityButton.title = label;
            section.visibilityButton.setAttribute("aria-label", label);
        };

        const update = () => {
            latestState = captureState();
            this.queueStateSave(latestState);
            invertColorButton.classList.toggle("is-active", invertForDarkMode);
            invertColorButton.setAttribute("aria-pressed", invertForDarkMode ? "true" : "false");
            previewElement.classList.toggle("is-dark", invertForDarkMode);
            let hasFormula = false;
            let hasVisibleFormula = false;
            const formulas: {
                formula: string;
                color: string;
                previewColor: string;
                showFormula: boolean;
                strokeStyle: StrokeStyle;
                lineWidth: number;
            }[] = [];
            for (const section of sections) {
                const selectedColor = section.colorInput.value;
                const effectiveColor = invertForDarkMode ? invertHexColor(selectedColor) : selectedColor;
                const formula = section.formulaInput.value;
                if (formula.trim()) {
                    hasFormula = true;
                }
                if (section.hidden) {
                    continue;
                }
                if (formula.trim()) {
                    hasVisibleFormula = true;
                }
                formulas.push({
                    formula,
                    color: effectiveColor,
                    previewColor: selectedColor,
                    showFormula: section.showFormulaInput.checked,
                    strokeStyle: section.strokeStyle,
                    lineWidth: section.lineWidth,
                });
            }
            if (!hasFormula) {
                outputElement.textContent = "";
                previewCanvas.innerHTML = "";
                previewElement.hidden = true;
                copyButton.disabled = true;
                compileButton.disabled = true;
                setMessage(i18n.formulaEmptyHint, "hint");
                return;
            }
            if (!hasVisibleFormula) {
                outputElement.textContent = "";
                previewCanvas.innerHTML = "";
                previewElement.hidden = true;
                copyButton.disabled = true;
                compileButton.disabled = true;
                setMessage(i18n.allFormulasHidden, "hint");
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
                previewCanvas.innerHTML = "";
                previewElement.hidden = true;
                copyButton.disabled = true;
                compileButton.disabled = true;
                setMessage(result.error, "error");
                return;
            }
            outputElement.textContent = result.tikz;
            previewCanvas.innerHTML = result.previewSvg;
            previewElement.hidden = false;
            copyButton.disabled = false;
            compileButton.disabled = false;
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
                updateVisibilityButton(section);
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

        function createFormulaSection(initial: {
            color: string;
            showFormula: boolean;
            formula: string;
            strokeStyle?: StrokeStyle;
            lineWidth?: number;
            hidden?: boolean;
        }): FormulaSectionRefs {
            const id = ++sectionId;
            const initialColor = normalizeHexColor(initial.color) || DEFAULT_FORMULA_COLORS[0];
            const initialLineWidth = normalizeLineWidth(initial.lineWidth, DEFAULT_LINE_WIDTH);
            const initialHidden = Boolean(initial.hidden);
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
  <div class="f2t-drag-handle" role="button" tabindex="0" aria-label="${i18n.dragToReorder}" title="${i18n.dragToReorder}">
    <svg class="f2t-drag-icon" viewBox="0 0 18 12" aria-hidden="true">
      <circle cx="3" cy="3" r="1.5"></circle>
      <circle cx="9" cy="3" r="1.5"></circle>
      <circle cx="15" cy="3" r="1.5"></circle>
      <circle cx="3" cy="9" r="1.5"></circle>
      <circle cx="9" cy="9" r="1.5"></circle>
      <circle cx="15" cy="9" r="1.5"></circle>
    </svg>
  </div>
  <div class="f2t-section-header">
    <span class="f2t-section-title"></span>
    <div class="f2t-section-actions">
      <button type="button" class="b3-button b3-button--outline f2t-section-remove">${i18n.remove}</button>
      <button type="button" class="b3-button b3-button--outline f2t-section-visibility" aria-pressed="true">
        <svg class="f2t-eye-icon f2t-eye-open" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"></path>
          <circle cx="12" cy="12" r="3"></circle>
        </svg>
        <svg class="f2t-eye-icon f2t-eye-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"></path>
          <circle cx="12" cy="12" r="3"></circle>
          <line x1="3" y1="3" x2="21" y2="21"></line>
        </svg>
      </button>
    </div>
  </div>
  <div class="f2t-field">
    <label class="f2t-label" for="f2t-formula-${id}">${i18n.formulaLabel}</label>
    <textarea id="f2t-formula-${id}" class="b3-text-field f2t-formula" spellcheck="false" autocomplete="off"
      placeholder="${i18n.formulaPlaceholder}"></textarea>
  </div>
  <div class="f2t-formula-options">
    <div class="f2t-color-row">
      <label class="f2t-label" for="f2t-color-${id}">${i18n.lineColorLabel}</label>
      <input id="f2t-color-${id}" class="f2t-color-input" type="color" value="${initialColor}">
      <input class="b3-text-field f2t-color-hex" type="text" value="${initialColor}" maxlength="7"
        spellcheck="false" autocomplete="off" aria-label="${i18n.hexColorLabel}" placeholder="#2563eb">
    </div>
    <div class="f2t-style-column">
      <div class="f2t-stroke-field">
        <span class="f2t-label">${i18n.strokeStyleLabel}</span>
        <div class="f2t-stroke-picker" role="radiogroup" aria-label="${i18n.strokeStyleLabel}">${strokeButtonsHtml}</div>
      </div>
      <div class="f2t-line-width-field">
        <label class="f2t-label" for="f2t-line-width-${id}">${i18n.lineWidthLabel}</label>
        <div class="f2t-line-width-control">
          <input id="f2t-line-width-${id}" class="f2t-line-width-range" type="range"
            min="${MIN_LINE_WIDTH}" max="${MAX_LINE_WIDTH}" step="0.1" value="${initialLineWidth}">
          <input class="b3-text-field f2t-line-width-number" type="number"
            min="${MIN_LINE_WIDTH}" max="${MAX_LINE_WIDTH}" step="0.1" value="${initialLineWidth}"
            aria-label="${i18n.lineWidthLabel}">
          <span class="f2t-line-width-unit">pt</span>
        </div>
      </div>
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
            const dragHandle = block.querySelector(".f2t-drag-handle") as HTMLElement;
            const removeButton = block.querySelector(".f2t-section-remove") as HTMLButtonElement;
            const visibilityButton = block.querySelector(".f2t-section-visibility") as HTMLButtonElement;
            const formulaInput = block.querySelector("textarea") as HTMLTextAreaElement;
            const colorInput = block.querySelector("input[type=color]") as HTMLInputElement;
            const hexColorInput = block.querySelector(".f2t-color-hex") as HTMLInputElement;
            const strokePicker = block.querySelector(".f2t-stroke-picker") as HTMLElement;
            const strokeButtons = Array.from(strokePicker.querySelectorAll(".f2t-stroke-option")) as HTMLButtonElement[];
            const lineWidthRange = block.querySelector(".f2t-line-width-range") as HTMLInputElement;
            const lineWidthNumber = block.querySelector(".f2t-line-width-number") as HTMLInputElement;
            const showFormulaInput = block.querySelector(".f2t-check input") as HTMLInputElement;
            const addRow = block.querySelector(".f2t-add-row") as HTMLElement;
            const addButton = block.querySelector(".f2t-add-another") as HTMLButtonElement;
            formulaInput.value = initial.formula;
            const initialStrokeStyle = initial.strokeStyle || DEFAULT_STROKE_STYLE;
            const refs: FormulaSectionRefs = {
                block,
                section,
                titleElement,
                dragHandle,
                removeButton,
                visibilityButton,
                formulaInput,
                colorInput,
                hexColorInput,
                strokeStyle: initialStrokeStyle,
                strokeButtons,
                lineWidth: initialLineWidth,
                lineWidthRange,
                lineWidthNumber,
                showFormulaInput,
                hidden: initialHidden,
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
            const applyLineWidth = (value: string | number, syncNumber: boolean) => {
                const normalized = normalizeLineWidth(value, DEFAULT_LINE_WIDTH);
                refs.lineWidth = normalized;
                lineWidthRange.value = String(normalized);
                if (syncNumber) {
                    lineWidthNumber.value = String(normalized);
                }
            };
            for (const button of strokeButtons) {
                button.addEventListener("click", () => {
                    setStrokeStyle(button.dataset.stroke as StrokeStyle);
                    update();
                });
            }
            setStrokeStyle(initialStrokeStyle);
            applyLineWidth(initialLineWidth, true);
            updateVisibilityButton(refs);
            formulaInput.addEventListener("input", update);
            colorInput.addEventListener("input", () => {
                hexColorInput.value = colorInput.value;
                hexColorInput.classList.remove("is-invalid");
                update();
            });
            colorInput.addEventListener("change", () => {
                hexColorInput.value = colorInput.value;
                hexColorInput.classList.remove("is-invalid");
                update();
            });
            hexColorInput.addEventListener("input", () => {
                const normalized = normalizeHexColor(hexColorInput.value);
                if (normalized) {
                    colorInput.value = normalized;
                    hexColorInput.classList.remove("is-invalid");
                    update();
                } else {
                    hexColorInput.classList.add("is-invalid");
                }
            });
            hexColorInput.addEventListener("change", () => {
                const normalized = normalizeHexColor(hexColorInput.value);
                if (normalized) {
                    hexColorInput.value = normalized;
                    colorInput.value = normalized;
                    hexColorInput.classList.remove("is-invalid");
                } else {
                    hexColorInput.value = colorInput.value;
                    hexColorInput.classList.remove("is-invalid");
                }
                update();
            });
            lineWidthRange.addEventListener("input", () => {
                applyLineWidth(lineWidthRange.value, true);
                update();
            });
            lineWidthNumber.addEventListener("input", () => {
                if (lineWidthNumber.value.trim() === "") {
                    return;
                }
                const parsed = Number(lineWidthNumber.value);
                if (!Number.isFinite(parsed)) {
                    return;
                }
                refs.lineWidth = normalizeLineWidth(parsed, DEFAULT_LINE_WIDTH);
                lineWidthRange.value = String(refs.lineWidth);
                update();
            });
            lineWidthNumber.addEventListener("change", () => {
                applyLineWidth(lineWidthNumber.value, true);
                update();
            });
            showFormulaInput.addEventListener("input", update);
            showFormulaInput.addEventListener("change", update);
            addButton.addEventListener("click", () => {
                addFormulaSection();
            });
            removeButton.addEventListener("click", () => {
                removeFormulaSection(refs);
            });
            visibilityButton.addEventListener("click", () => {
                refs.hidden = !refs.hidden;
                updateVisibilityButton(refs);
                update();
            });

            let dragPointerId: number | null = null;
            let dragStartY = 0;
            let dragActive = false;
            const finishDrag = () => {
                if (dragPointerId === null) {
                    return;
                }
                const pointerId = dragPointerId;
                dragPointerId = null;
                try {
                    dragHandle.releasePointerCapture(pointerId);
                } catch (error) {
                    console.log(`[${pluginName}] release pointer capture failed:`, error);
                }
                if (!dragActive) {
                    return;
                }
                dragActive = false;
                dragHandle.classList.remove("is-dragging");
                refs.block.classList.remove("is-dragging");
                formulaContainer.classList.remove("is-reordering");
                const ordered: FormulaSectionRefs[] = [];
                for (const element of Array.from(formulaContainer.children)) {
                    if (!(element instanceof HTMLElement)) {
                        continue;
                    }
                    const match = sections.find(item => item.block === element);
                    if (match) {
                        ordered.push(match);
                    }
                }
                if (ordered.length === sections.length) {
                    sections.splice(0, sections.length, ...ordered);
                }
                refreshSections();
                update();
            };
            dragHandle.addEventListener("pointerdown", event => {
                if (sections.length <= 1) {
                    return;
                }
                if (event.pointerType === "mouse" && event.button !== 0) {
                    return;
                }
                event.preventDefault();
                dragPointerId = event.pointerId;
                dragStartY = event.clientY;
                dragActive = false;
                try {
                    dragHandle.setPointerCapture(event.pointerId);
                } catch (error) {
                    console.log(`[${pluginName}] set pointer capture failed:`, error);
                }
            });
            dragHandle.addEventListener("pointermove", event => {
                if (dragPointerId === null || event.pointerId !== dragPointerId) {
                    return;
                }
                if (!dragActive) {
                    if (Math.abs(event.clientY - dragStartY) < 4) {
                        return;
                    }
                    dragActive = true;
                    dragHandle.classList.add("is-dragging");
                    refs.block.classList.add("is-dragging");
                    formulaContainer.classList.add("is-reordering");
                }
                event.preventDefault();
                let reference: HTMLElement | null = null;
                for (const other of sections) {
                    if (other === refs) {
                        continue;
                    }
                    const rect = other.block.getBoundingClientRect();
                    if (event.clientY < rect.top + rect.height / 2) {
                        reference = other.block;
                        break;
                    }
                }
                if (reference === refs.block.nextElementSibling) {
                    return;
                }
                formulaContainer.insertBefore(refs.block, reference);
            });
            dragHandle.addEventListener("pointerup", finishDrag);
            dragHandle.addEventListener("pointercancel", finishDrag);
            dragHandle.addEventListener("keydown", event => {
                if (event.key !== "ArrowUp" && event.key !== "ArrowDown") {
                    return;
                }
                const currentIndex = sections.indexOf(refs);
                if (currentIndex < 0) {
                    return;
                }
                const targetIndex = event.key === "ArrowUp" ? currentIndex - 1 : currentIndex + 1;
                if (targetIndex < 0 || targetIndex >= sections.length) {
                    return;
                }
                event.preventDefault();
                sections.splice(currentIndex, 1);
                sections.splice(targetIndex, 0, refs);
                for (const item of sections) {
                    formulaContainer.appendChild(item.block);
                }
                refreshSections();
                update();
                dragHandle.focus();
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
                lineWidth: DEFAULT_LINE_WIDTH,
                hidden: false,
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

        compileButton.addEventListener("click", () => {
            const text = outputElement.textContent || "";
            if (!text) {
                return;
            }
            const embedPlugin = this.app.plugins.find(plugin => plugin.name === "siyuan-embed-tikz") as unknown as {
                newTikZImage?: (
                    blockID: string,
                    tikzCode: string,
                    callback?: (imageInfo: { imageURL: string; tikzCode: string; }) => void,
                ) => void;
                openEditDialog?: (
                    imageInfo: { imageURL: string; tikzCode: string; },
                    autoCompile?: boolean,
                    autoClose?: boolean,
                ) => void;
            } | undefined;
            if (
                !embedPlugin ||
                typeof embedPlugin.newTikZImage !== "function" ||
                typeof embedPlugin.openEditDialog !== "function"
            ) {
                const notice = i18n.compilePluginMissing;
                setMessage(notice, "warning");
                showMessage(notice, 8000, "error");
                return;
            }
            const blockId = this.compileBlockId || this.findActiveBlockId();
            if (!blockId) {
                const notice = i18n.compileBlockMissing;
                setMessage(notice, "warning");
                showMessage(notice, 6000, "error");
                return;
            }
            const newTikZImage = embedPlugin.newTikZImage.bind(embedPlugin);
            const openEditDialog = embedPlugin.openEditDialog.bind(embedPlugin);
            compileButton.disabled = true;
            if (this.compileTimer !== null) {
                clearTimeout(this.compileTimer);
            }
            let invoked = false;
            this.compileTimer = setTimeout(() => {
                this.compileTimer = null;
                if (invoked) {
                    return;
                }
                invoked = true;
                if (compileButton.isConnected) {
                    compileButton.disabled = false;
                }
                setMessage(i18n.compileFailed, "error");
            }, 15000);
            try {
                newTikZImage(blockId, text, imageInfo => {
                    if (invoked) {
                        return;
                    }
                    invoked = true;
                    if (this.compileTimer !== null) {
                        clearTimeout(this.compileTimer);
                        this.compileTimer = null;
                    }
                    if (!imageInfo) {
                        if (compileButton.isConnected) {
                            compileButton.disabled = false;
                        }
                        setMessage(i18n.compileFailed, "error");
                        showMessage(i18n.compileFailed, 6000, "error");
                        return;
                    }
                    if (this.dialog !== null) {
                        this.closeDialog();
                    }
                    try {
                        openEditDialog(imageInfo, true, true);
                    } catch (error) {
                        console.log(`[${this.name}] embed-tikz compile failed:`, error);
                        showMessage(i18n.compileFailed, 6000, "error");
                    }
                });
            } catch (error) {
                invoked = true;
                if (this.compileTimer !== null) {
                    clearTimeout(this.compileTimer);
                    this.compileTimer = null;
                }
                compileButton.disabled = false;
                console.log(`[${this.name}] embed-tikz compile failed:`, error);
                setMessage(i18n.compileFailed, "error");
                showMessage(i18n.compileFailed, 6000, "error");
            }
        });

        for (const formulaState of state.formulas) {
            const section = createFormulaSection(formulaState);
            formulaContainer.appendChild(section.block);
            sections.push(section);
        }
        refreshSections();
        update();
    }
}
