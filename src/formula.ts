export interface FormulaGraphOptions {
    formula: string;
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
    color: string;
    showAxisNumbers: boolean;
    showReferenceLines: boolean;
    showFormula: boolean;
}

export type StrokeStyle = "solid" | "long-dash" | "short-dash" | "mixed-dash";
export const DEFAULT_STROKE_STYLE: StrokeStyle = "solid";
const STROKE_STYLE_PATTERNS: { [key: string]: string; } = {
    solid: "",
    "long-dash": "dash pattern=on 7pt off 3pt",
    "short-dash": "dash pattern=on 3.5pt off 1.5pt",
    "mixed-dash": "dash pattern=on 7pt off 3pt on 3.5pt off 1.5pt",
};

export interface FormulaSeriesOptions {
    formula: string;
    color: string;
    showFormula: boolean;
    strokeStyle?: StrokeStyle;
}

export interface MultiFormulaGraphOptions {
    formulas: FormulaSeriesOptions[];
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
    showAxisNumbers: boolean;
    showReferenceLines: boolean;
}

export interface FormulaGraphSuccess {
    ok: true;
    tikz: string;
    label: string;
    labels?: string[];
    warning?: string;
}

export interface FormulaGraphFailure {
    ok: false;
    error: string;
}

export type FormulaGraphResult = FormulaGraphSuccess | FormulaGraphFailure;

export const MAX_FORMULAS = 5;
export const DEFAULT_FORMULA_COLORS = ["#2563eb", "#dc2626", "#16a34a", "#d97706", "#7c3aed"];
export const DEFAULT_GRAPH_OPTIONS = {
    xMin: -10,
    xMax: 10,
    yMin: -10,
    yMax: 10,
    color: "#2563eb",
    showAxisNumbers: true,
    showReferenceLines: true,
    showFormula: true,
};

class FormulaError extends Error {
}

type ExprNode =
    | { kind: "number"; value: number; }
    | { kind: "variable"; }
    | { kind: "constant"; name: "pi" | "e"; }
    | { kind: "negate"; arg: ExprNode; }
    | { kind: "binary"; op: "+" | "-" | "*" | "/" | "^"; left: ExprNode; right: ExprNode; }
    | { kind: "call"; name: string; arg: ExprNode; base?: ExprNode; };

interface Token {
    kind: "number" | "ident" | "command" | "op" | "lparen" | "rparen" | "lbrace" | "rbrace" | "lbracket" | "rbracket";
    value: string;
    num?: number;
}

const FUNCTION_ALIASES: { [key: string]: string; } = {
    arcsin: "asin",
    arccos: "acos",
    arctan: "atan",
    dfrac: "frac",
    tfrac: "frac",
};

const SPECIAL_COMMANDS = ["frac", "sqrt"];
const FUNCTION_NAMES = [
    "sin", "cos", "tan", "cot", "sec", "csc",
    "asin", "acos", "atan",
    "sinh", "cosh", "tanh", "coth",
    "ln", "log", "exp", "abs", "floor", "ceil",
];
const ALL_COMMANDS = [...FUNCTION_NAMES, ...SPECIAL_COMMANDS, "pi"];
const SORTED_COMMANDS = [...ALL_COMMANDS, "arcsin", "arccos", "arctan", "dfrac", "tfrac"].sort((a, b) => b.length - a.length);
const SKIPPED_COMMANDS = [
    "left", "right", "big", "Big", "bigg", "Bigg", "bigl", "bigr", "Bigl", "Bigr",
    "biggl", "biggr", "Biggl", "Biggr", "quad", "qquad",
];

function findMatchingPrefix(word: string, start: number): string | null {
    const rest = word.slice(start);
    for (const command of SORTED_COMMANDS) {
        if (rest.indexOf(command) === 0) {
            return command;
        }
    }
    return null;
}

function emitLetters(word: string, tokens: Token[], allowUnknownSplit: boolean): void {
    let index = 0;
    while (index < word.length) {
        const command = findMatchingPrefix(word, index);
        if (command) {
            if (command === "pi") {
                tokens.push({kind: "ident", value: "pi"});
            } else {
                tokens.push({kind: "command", value: FUNCTION_ALIASES[command] || command});
            }
            index += command.length;
            continue;
        }
        if (!allowUnknownSplit) {
            throw new FormulaError(`Unsupported LaTeX command "\\${word}".`);
        }
        tokens.push({kind: "ident", value: word[index]});
        index++;
    }
}

function tokenize(input: string): Token[] {
    const tokens: Token[] = [];
    let index = 0;
    while (index < input.length) {
        const char = input[index];
        if (/\s/.test(char)) {
            index++;
            continue;
        }
        if (char === "\\") {
            index++;
            if (index >= input.length) {
                throw new FormulaError("Unexpected backslash at the end of the formula.");
            }
            const next = input[index];
            if (/[a-zA-Z]/.test(next)) {
                const start = index;
                while (index < input.length && /[a-zA-Z]/.test(input[index])) {
                    index++;
                }
                const rawName = input.slice(start, index);
                const name = FUNCTION_ALIASES[rawName] || rawName;
                if (SKIPPED_COMMANDS.indexOf(name) >= 0) {
                    continue;
                }
                if (name === "cdot" || name === "times") {
                    tokens.push({kind: "op", value: "*"});
                    continue;
                }
                if (name === "div") {
                    tokens.push({kind: "op", value: "/"});
                    continue;
                }
                if (name === "lvert" || name === "rvert" || name === "vert" || name === "mid") {
                    tokens.push({kind: "op", value: "|"});
                    continue;
                }
                if (name === "pi") {
                    tokens.push({kind: "ident", value: "pi"});
                    continue;
                }
                if (ALL_COMMANDS.indexOf(name) >= 0) {
                    tokens.push({kind: "command", value: name});
                    continue;
                }
                const prefixCommand = findMatchingPrefix(rawName, 0);
                if (prefixCommand) {
                    emitLetters(rawName, tokens, true);
                    continue;
                }
                throw new FormulaError(`Unsupported LaTeX command "\\${rawName}".`);
            }
            if (",;:! ".indexOf(next) >= 0) {
                index++;
                continue;
            }
            if (next === "|") {
                tokens.push({kind: "op", value: "|"});
                index++;
                continue;
            }
            if (next === "{") {
                tokens.push({kind: "lbrace", value: "{"});
                index++;
                continue;
            }
            if (next === "}") {
                tokens.push({kind: "rbrace", value: "}"});
                index++;
                continue;
            }
            if (next === "(" || next === ")" || next === "[" || next === "]") {
                const kind = next === "(" ? "lparen" : next === ")" ? "rparen" : next === "[" ? "lbracket" : "rbracket";
                tokens.push({kind, value: next});
                index++;
                continue;
            }
            throw new FormulaError(`Unsupported LaTeX command "\\${next}".`);
        }
        if (/[0-9.]/.test(char)) {
            const match = /^(\d+(\.\d*)?|\.\d+)/.exec(input.slice(index));
            if (!match) {
                throw new FormulaError(`Invalid number near "${input.slice(index, index + 8)}".`);
            }
            const raw = match[0];
            const value = Number(raw);
            if (!Number.isFinite(value)) {
                throw new FormulaError(`Invalid number "${raw}".`);
            }
            tokens.push({kind: "number", value: raw, num: value});
            index += raw.length;
            continue;
        }
        if (/[a-zA-Z]/.test(char)) {
            const start = index;
            while (index < input.length && /[a-zA-Z]/.test(input[index])) {
                index++;
            }
            emitLetters(input.slice(start, index), tokens, true);
            continue;
        }
        if ("+-*/^_".indexOf(char) >= 0) {
            tokens.push({kind: "op", value: char});
            index++;
            continue;
        }
        if (char === "|") {
            tokens.push({kind: "op", value: "|"});
            index++;
            continue;
        }
        if (char === "(") {
            tokens.push({kind: "lparen", value: char});
            index++;
            continue;
        }
        if (char === ")") {
            tokens.push({kind: "rparen", value: char});
            index++;
            continue;
        }
        if (char === "{") {
            tokens.push({kind: "lbrace", value: char});
            index++;
            continue;
        }
        if (char === "}") {
            tokens.push({kind: "rbrace", value: char});
            index++;
            continue;
        }
        if (char === "[") {
            tokens.push({kind: "lbracket", value: char});
            index++;
            continue;
        }
        if (char === "]") {
            tokens.push({kind: "rbracket", value: char});
            index++;
            continue;
        }
        if (char === "=") {
            throw new FormulaError("Unexpected '='. Enter a single expression of x, or an assignment such as y = x^2.");
        }
        throw new FormulaError(`Unsupported character "${char}".`);
    }
    return tokens;
}

class Parser {
    private readonly tokens: Token[];
    private index = 0;

    constructor(tokens: Token[]) {
        this.tokens = tokens;
    }

    parse(): ExprNode {
        if (this.tokens.length === 0) {
            throw new FormulaError("Enter a formula to plot.");
        }
        const node = this.parseExpression();
        if (!this.isAtEnd()) {
            throw new FormulaError(`Unexpected token "${this.peek().value}" in formula.`);
        }
        return node;
    }

    private peek(): Token | null {
        return this.index < this.tokens.length ? this.tokens[this.index] : null;
    }

    private isAtEnd(): boolean {
        return this.index >= this.tokens.length;
    }

    private consume(): Token {
        const token = this.peek();
        if (!token) {
            throw new FormulaError("Unexpected end of formula.");
        }
        this.index++;
        return token;
    }

    private match(kind: Token["kind"]): Token | null {
        const token = this.peek();
        if (token && token.kind === kind) {
            this.index++;
            return token;
        }
        return null;
    }

    private matchOp(value: string): boolean {
        const token = this.peek();
        if (token && token.kind === "op" && token.value === value) {
            this.index++;
            return true;
        }
        return false;
    }

    private expect(kind: Token["kind"], message: string): Token {
        const token = this.match(kind);
        if (!token) {
            throw new FormulaError(message);
        }
        return token;
    }

    private startsPrimary(token: Token | null): boolean {
        if (!token) return false;
        return ["number", "ident", "command", "lparen", "lbrace", "lbracket"].indexOf(token.kind) >= 0;
    }

    private parseExpression(): ExprNode {
        let left = this.parseTerm();
        for (;;) {
            if (this.matchOp("+")) {
                left = {kind: "binary", op: "+", left, right: this.parseTerm()};
            } else if (this.matchOp("-")) {
                left = {kind: "binary", op: "-", left, right: this.parseTerm()};
            } else {
                break;
            }
        }
        return left;
    }

    private parseTerm(): ExprNode {
        let left = this.parseUnary();
        for (;;) {
            if (this.matchOp("*")) {
                left = {kind: "binary", op: "*", left, right: this.parseUnary()};
            } else if (this.matchOp("/")) {
                left = {kind: "binary", op: "/", left, right: this.parseUnary()};
            } else if (this.startsPrimary(this.peek())) {
                left = {kind: "binary", op: "*", left, right: this.parseUnary()};
            } else {
                break;
            }
        }
        return left;
    }

    private parseUnary(): ExprNode {
        if (this.matchOp("-")) {
            return {kind: "negate", arg: this.parseUnary()};
        }
        if (this.matchOp("+")) {
            return this.parseUnary();
        }
        return this.parsePower();
    }

    private parsePower(): ExprNode {
        const base = this.parsePrimary();
        if (this.matchOp("^")) {
            return {kind: "binary", op: "^", left: base, right: this.parseUnary()};
        }
        return base;
    }

    private parseGroup(kind: "lbrace" | "rbrace" | "lparen" | "rparen" | "lbracket" | "rbracket", open: Token): ExprNode {
        const node = this.parseExpression();
        this.expect(kind, `Missing closing "${open.value}".`);
        return node;
    }

    private parsePrimary(): ExprNode {
        const token = this.peek();
        if (!token) {
            throw new FormulaError("Unexpected end of formula.");
        }
        if (token.kind === "number") {
            this.consume();
            return {kind: "number", value: token.num as number};
        }
        if (token.kind === "ident") {
            this.consume();
            if (token.value === "x") {
                return {kind: "variable"};
            }
            if (token.value === "pi") {
                return {kind: "constant", name: "pi"};
            }
            if (token.value === "e") {
                return {kind: "constant", name: "e"};
            }
            throw new FormulaError(`Unsupported variable "${token.value}". Use x as the variable.`);
        }
        if (token.kind === "command") {
            return this.parseCommand();
        }
        if (token.kind === "lparen") {
            this.consume();
            return this.parseGroup("rparen", token);
        }
        if (token.kind === "lbrace") {
            this.consume();
            return this.parseGroup("rbrace", token);
        }
        if (token.kind === "lbracket") {
            this.consume();
            return this.parseGroup("rbracket", token);
        }
        if (token.kind === "op" && token.value === "|") {
            this.consume();
            const arg = this.parseExpression();
            if (!this.matchOp("|")) {
                throw new FormulaError('Missing closing "|" for absolute value.');
            }
            return {kind: "call", name: "abs", arg};
        }
        throw new FormulaError(`Unexpected token "${token.value}" in formula.`);
    }

    private parseArgument(context: string): ExprNode {
        const token = this.peek();
        if (!token) {
            throw new FormulaError(`Missing ${context}.`);
        }
        if (token.kind === "lbrace") {
            this.consume();
            return this.parseGroup("rbrace", token);
        }
        if (token.kind === "lparen") {
            this.consume();
            return this.parseGroup("rparen", token);
        }
        return this.parseUnary();
    }

    private parseCommand(): ExprNode {
        const token = this.consume();
        const name = token.value;
        if (name === "frac") {
            const numerator = this.parseArgument("numerator for \\frac");
            const denominator = this.parseArgument("denominator for \\frac");
            return {kind: "binary", op: "/", left: numerator, right: denominator};
        }
        if (name === "sqrt") {
            let rootIndex: ExprNode = {kind: "number", value: 2};
            if (this.match("lbracket")) {
                rootIndex = this.parseExpression();
                this.expect("rbracket", 'Missing "]" in \\sqrt[index].');
            }
            const arg = this.parseArgument("argument for \\sqrt");
            if (rootIndex.kind === "number" && rootIndex.value === 2) {
                return {kind: "call", name: "sqrt", arg};
            }
            return {
                kind: "binary",
                op: "^",
                left: arg,
                right: {kind: "binary", op: "/", left: {kind: "number", value: 1}, right: rootIndex},
            };
        }
        if (FUNCTION_NAMES.indexOf(name) >= 0) {
            let exponent: ExprNode | null = null;
            let base: ExprNode | null = null;
            for (;;) {
                if (this.matchOp("^")) {
                    exponent = this.parseUnary();
                    continue;
                }
                if (this.matchOp("_")) {
                    if (name !== "log") {
                        throw new FormulaError(`Subscript base is only supported for \\log, not \\${name}.`);
                    }
                    if (base) {
                        throw new FormulaError("Only one logarithm base is supported.");
                    }
                    base = this.parseLogBase();
                    continue;
                }
                break;
            }
            const arg = this.parseArgument(`argument for \\${name}`);
            let node: ExprNode = base ? {kind: "call", name, arg, base} : {kind: "call", name, arg};
            if (exponent) {
                node = {kind: "binary", op: "^", left: node, right: exponent};
            }
            return node;
        }
        throw new FormulaError(`Unsupported command "\\${name}".`);
    }

    private parseLogBase(): ExprNode {
        const open = this.match("lbrace");
        if (open) {
            return this.parseGroup("rbrace", open);
        }
        if (this.matchOp("-")) {
            return {kind: "negate", arg: this.parseLogBase()};
        }
        if (this.matchOp("+")) {
            return this.parseLogBase();
        }
        if (!this.startsPrimary(this.peek())) {
            throw new FormulaError("Missing base for \\log.");
        }
        return this.parsePrimary();
    }
}

function evaluate(node: ExprNode, x: number): number {
    switch (node.kind) {
        case "number":
            return node.value;
        case "variable":
            return x;
        case "constant":
            return node.name === "pi" ? Math.PI : Math.E;
        case "negate":
            return -evaluate(node.arg, x);
        case "binary": {
            const left = evaluate(node.left, x);
            const right = evaluate(node.right, x);
            switch (node.op) {
                case "+":
                    return left + right;
                case "-":
                    return left - right;
                case "*":
                    return left * right;
                case "/":
                    return left / right;
                case "^":
                    return Math.pow(left, right);
            }
            return NaN;
        }
        case "call": {
            const value = evaluate(node.arg, x);
            if (node.name === "log" && node.base) {
                const base = evaluate(node.base, x);
                if (!(base > 0) || base === 1) {
                    return NaN;
                }
                return Math.log(value) / Math.log(base);
            }
            switch (node.name) {
                case "sin":
                    return Math.sin(value);
                case "cos":
                    return Math.cos(value);
                case "tan":
                    return Math.tan(value);
                case "cot":
                    return 1 / Math.tan(value);
                case "sec":
                    return 1 / Math.cos(value);
                case "csc":
                    return 1 / Math.sin(value);
                case "asin":
                    return Math.asin(value);
                case "acos":
                    return Math.acos(value);
                case "atan":
                    return Math.atan(value);
                case "sinh":
                    return Math.sinh(value);
                case "cosh":
                    return Math.cosh(value);
                case "tanh":
                    return Math.tanh(value);
                case "coth":
                    return 1 / Math.tanh(value);
                case "ln":
                    return Math.log(value);
                case "log":
                    return Math.log(value) / Math.LN10;
                case "exp":
                    return Math.exp(value);
                case "abs":
                    return Math.abs(value);
                case "floor":
                    return Math.floor(value);
                case "ceil":
                    return Math.ceil(value);
                case "sqrt":
                    return Math.sqrt(value);
                default:
                    return NaN;
            }
        }
    }
    return NaN;
}

function prepareFormula(input: string): { expression: string; label: string; } {
    let source = (input || "").trim();
    if (!source) {
        throw new FormulaError("Enter a LaTeX formula to plot.");
    }
    if (source.length >= 4 && source.indexOf("$$") === 0 && source.slice(-2) === "$$") {
        source = source.slice(2, -2).trim();
    } else if (source.length >= 2 && source[0] === "$" && source[source.length - 1] === "$") {
        source = source.slice(1, -1).trim();
    } else if (source.length >= 4 && source.indexOf("\\[") === 0 && source.slice(-2) === "\\]") {
        source = source.slice(2, -2).trim();
    } else if (source.length >= 4 && source.indexOf("\\(") === 0 && source.slice(-2) === "\\)") {
        source = source.slice(2, -2).trim();
    }
    source = source.replace(/^\\displaystyle\s*/, "").trim();
    if (!source) {
        throw new FormulaError("Enter a LaTeX formula to plot.");
    }

    const firstEquals = source.indexOf("=");
    const lastEquals = source.lastIndexOf("=");
    let leftSide = "";
    let expression = source;
    if (firstEquals >= 0) {
        if (firstEquals !== lastEquals) {
            throw new FormulaError("Only one '=' is supported. Enter a single function of x.");
        }
        leftSide = source.slice(0, firstEquals).trim();
        expression = source.slice(firstEquals + 1).trim();
        if (!/^(?:y|f\s*\(\s*x\s*\)|g\s*\(\s*x\s*\)|h\s*\(\s*x\s*\))$/i.test(leftSide)) {
            throw new FormulaError("Unsupported equation. Use y = ... or f(x) = ... with a function of x.");
        }
        if (!expression) {
            throw new FormulaError("Enter an expression after '='.");
        }
    }
    const normalizedLeft = leftSide.replace(/\s+/g, "");
    const label = normalizedLeft ? `${normalizedLeft} = ${expression}` : `f(x) = ${expression}`;
    return {expression, label};
}

function validateBounds(options: { xMin: number; xMax: number; yMin: number; yMax: number; }): void {
    const names: [string, number][] = [
        ["Domain minimum", options.xMin],
        ["Domain maximum", options.xMax],
        ["Range minimum", options.yMin],
        ["Range maximum", options.yMax],
    ];
    for (const [name, value] of names) {
        if (typeof value !== "number" || !Number.isFinite(value)) {
            throw new FormulaError(`${name} must be a valid number.`);
        }
    }
    if (options.xMin >= options.xMax) {
        throw new FormulaError("Domain minimum must be less than maximum.");
    }
    if (options.yMin >= options.yMax) {
        throw new FormulaError("Range minimum must be less than maximum.");
    }
    if (!Number.isFinite(options.xMax - options.xMin)) {
        throw new FormulaError("Domain span is too large to process.");
    }
    if (!Number.isFinite(options.yMax - options.yMin)) {
        throw new FormulaError("Range span is too large to process.");
    }
}

function normalizeColor(color: string): string {
    const raw = (color || "").trim().replace(/^#/, "");
    if (/^[0-9a-fA-F]{6}$/.test(raw)) {
        return raw.toUpperCase();
    }
    if (/^[0-9a-fA-F]{3}$/.test(raw)) {
        return raw.split("").map(char => char + char).join("").toUpperCase();
    }
    return "2563EB";
}

export function invertHexColor(color: string): string {
    let raw = (color || "").trim().replace(/^#/, "");
    if (/^[0-9a-fA-F]{3}$/.test(raw)) {
        raw = raw.split("").map(char => char + char).join("");
    }
    if (!/^[0-9a-fA-F]{6}$/.test(raw)) {
        raw = "2563EB";
    }
    let inverted = "";
    for (let index = 0; index < 6; index += 2) {
        const value = 255 - parseInt(raw.slice(index, index + 2), 16);
        const hex = value.toString(16);
        inverted += hex.length === 1 ? `0${hex}` : hex;
    }
    return `#${inverted.toUpperCase()}`;
}

function niceStep(span: number, targetCount: number): number {
    const rawStep = span / Math.max(1, targetCount);
    const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const normalized = rawStep / magnitude;
    let factor: number;
    if (normalized <= 1) {
        factor = 1;
    } else if (normalized <= 2) {
        factor = 2;
    } else if (normalized <= 2.5) {
        factor = 2.5;
    } else if (normalized <= 5) {
        factor = 5;
    } else {
        factor = 10;
    }
    return Number((factor * magnitude).toPrecision(12));
}

export function getNiceTicks(min: number, max: number, targetCount: number): number[] {
    const span = max - min;
    if (!Number.isFinite(span) || span <= 0 || !Number.isFinite(targetCount) || targetCount <= 0) {
        return [min, max].filter(value => Number.isFinite(value));
    }
    const step = niceStep(span, targetCount);
    if (!Number.isFinite(step) || step <= 0) {
        return [min, max];
    }
    if (!Number.isFinite(span / step)) {
        return [min, max];
    }
    const epsilon = Math.abs(step) * 1e-9;
    const start = Math.ceil(min / step - 1e-12) * step;
    const ticks: number[] = [];
    for (let i = 0; i < 200; i++) {
        let value = start + i * step;
        if (value > max + epsilon) {
            break;
        }
        if (value < min - epsilon) {
            continue;
        }
        value = Number(value.toPrecision(12));
        if (value === 0) {
            value = 0;
        }
        if (Math.abs(value - min) <= epsilon) {
            value = min;
        }
        if (Math.abs(value - max) <= epsilon) {
            value = max;
        }
        if (value < min - epsilon || value > max + epsilon) {
            continue;
        }
        if (ticks.length === 0 || Math.abs(value - ticks[ticks.length - 1]) > epsilon) {
            ticks.push(value);
        }
    }
    if (ticks.length === 0) {
        return [min, max];
    }
    return ticks;
}

function decimalsForStep(step: number): number {
    if (!Number.isFinite(step) || step === 0) {
        return 6;
    }
    for (let decimals = 0; decimals <= 10; decimals++) {
        const scaled = step * Math.pow(10, decimals);
        if (Math.abs(scaled - Math.round(scaled)) <= 1e-8 * Math.max(1, Math.abs(scaled))) {
            return decimals;
        }
    }
    return 10;
}

function formatTickNumber(value: number, step: number): string {
    if (value === 0) {
        return "0";
    }
    const abs = Math.abs(value);
    if (abs >= 100000 || abs < 0.001) {
        let exponent = Math.floor(Math.log10(abs));
        let mantissa = Number((value / Math.pow(10, exponent)).toPrecision(3));
        if (Math.abs(mantissa) >= 10) {
            mantissa /= 10;
            exponent++;
        }
        if (Math.abs(mantissa) === 1) {
            return `${mantissa < 0 ? "-" : ""}10^{${exponent}}`;
        }
        return `${mantissa}\\times 10^{${exponent}}`;
    }
    const decimals = decimalsForStep(step);
    let text = value.toFixed(decimals);
    if (text.indexOf(".") >= 0) {
        text = text.replace(/0+$/, "").replace(/\.$/, "");
    }
    return text === "-0" ? "0" : text;
}

function formatCoord(value: number): string {
    if (!Number.isFinite(value)) {
        return "0";
    }
    let rounded = Math.round(value * 1000) / 1000;
    if (rounded === 0) {
        rounded = 0;
    }
    let text = rounded.toFixed(3);
    if (text.indexOf(".") >= 0) {
        text = text.replace(/\.?0+$/, "");
    }
    return text === "-0" ? "0" : text;
}

interface CanvasPoint {
    x: number;
    y: number;
}

function normalizeStrokeStyle(style: StrokeStyle | string | undefined): StrokeStyle {
    if (style && STROKE_STYLE_PATTERNS[style]) {
        return style as StrokeStyle;
    }
    if (style === "solid") {
        return "solid";
    }
    return DEFAULT_STROKE_STYLE;
}

interface PreparedSeries {
    expression: ExprNode;
    label: string;
    color: string;
    showFormula: boolean;
    strokeStyle: StrokeStyle;
}

function renderTikZ(
    series: PreparedSeries[],
    options: MultiFormulaGraphOptions,
): { tikz: string; warning?: string; } {
    const width = 12;
    const height = 7.5;
    const samples = 360;
    const xTicks = getNiceTicks(options.xMin, options.xMax, 8);
    const yTicks = getNiceTicks(options.yMin, options.yMax, 6);
    const xStep = xTicks.length > 1 ? Math.abs(xTicks[1] - xTicks[0]) : 0;
    const yStep = yTicks.length > 1 ? Math.abs(yTicks[1] - yTicks[0]) : 0;
    const mapX = (x: number) => ((x - options.xMin) / (options.xMax - options.xMin)) * width;
    const mapY = (y: number) => ((y - options.yMin) / (options.yMax - options.yMin)) * height;

    const xAxisValue = options.yMin <= 0 && options.yMax >= 0 ? 0 : options.yMin > 0 ? options.yMin : options.yMax;
    const yAxisValue = options.xMin <= 0 && options.xMax >= 0 ? 0 : options.xMin > 0 ? options.xMin : options.xMax;
    const axisY = mapY(xAxisValue);
    const axisX = mapX(yAxisValue);

    const lines: string[] = [];
    if (options.showReferenceLines) {
        lines.push("% Reference lines");
        for (const value of xTicks) {
            const px = mapX(value);
            lines.push(`\\draw[very thin, gray!30] (${formatCoord(px)},0) -- (${formatCoord(px)},${formatCoord(height)});`);
        }
        for (const value of yTicks) {
            const py = mapY(value);
            lines.push(`\\draw[very thin, gray!30] (0,${formatCoord(py)}) -- (${formatCoord(width)},${formatCoord(py)});`);
        }
    }

    lines.push("% Axes");
    lines.push(`\\draw[->, line width=0.8pt] (0,${formatCoord(axisY)}) -- (${formatCoord(width)},${formatCoord(axisY)}) node[below right] {$x$};`);
    lines.push(`\\draw[->, line width=0.8pt] (${formatCoord(axisX)},0) -- (${formatCoord(axisX)},${formatCoord(height)}) node[above left] {$y$};`);

    lines.push("% Ticks");
    const xLabelAbove = axisY > height * 0.82;
    for (const value of xTicks) {
        const px = mapX(value);
        const x = formatCoord(px);
        lines.push(`\\draw[line width=0.5pt] (${x},${formatCoord(axisY - 0.08)}) -- (${x},${formatCoord(axisY + 0.08)});`);
        if (options.showAxisNumbers && value !== 0) {
            const labelY = xLabelAbove ? axisY + 0.22 : axisY - 0.22;
            const anchor = xLabelAbove ? "south" : "north";
            lines.push(
                `\\node[anchor=${anchor}, inner sep=1pt, font=\\scriptsize] at (${x},${formatCoord(labelY)}) ` +
                `{$${formatTickNumber(value, xStep)}$};`,
            );
        }
    }
    const yLabelOnLeft = axisX < width * 0.82;
    for (const value of yTicks) {
        const py = mapY(value);
        const y = formatCoord(py);
        lines.push(`\\draw[line width=0.5pt] (${formatCoord(axisX - 0.08)},${y}) -- (${formatCoord(axisX + 0.08)},${y});`);
        if (options.showAxisNumbers && value !== 0) {
            const labelX = yLabelOnLeft ? axisX - 0.2 : axisX + 0.2;
            const anchor = yLabelOnLeft ? "east" : "west";
            lines.push(
                `\\node[anchor=${anchor}, inner sep=1pt, font=\\scriptsize] at (${formatCoord(labelX)},${y}) ` +
                `{$${formatTickNumber(value, yStep)}$};`,
            );
        }
    }

    const sampleSeries = (expression: ExprNode): CanvasPoint[][] => {
        const segments: CanvasPoint[][] = [];
        let current: CanvasPoint[] = [];
        const flush = () => {
            if (current.length >= 2) {
                segments.push(current);
            }
            current = [];
        };
        for (let i = 0; i <= samples; i++) {
            const x = options.xMin + (options.xMax - options.xMin) * (i / samples);
            const y = evaluate(expression, x);
            if (!Number.isFinite(y) || y < options.yMin || y > options.yMax) {
                flush();
                continue;
            }
            const point: CanvasPoint = {x: mapX(x), y: mapY(y)};
            if (current.length > 0) {
                const previous = current[current.length - 1];
                if (Math.abs(point.y - previous.y) > height * 0.65) {
                    flush();
                }
            }
            current.push(point);
        }
        flush();
        return segments;
    };

    const seriesSegments = series.map(item => sampleSeries(item.expression));
    let hasVisibleCurve = false;
    const curveLines: string[] = [];
    for (let seriesIndex = 0; seriesIndex < series.length; seriesIndex++) {
        const segments = seriesSegments[seriesIndex];
        if (segments.length === 0) {
            continue;
        }
        if (!hasVisibleCurve) {
            curveLines.push("% Curves");
            curveLines.push("\\begin{scope}");
            curveLines.push(`\\clip (0,0) rectangle (${formatCoord(width)},${formatCoord(height)});`);
            hasVisibleCurve = true;
        }
        const colorName = seriesIndex === 0 ? "plotcolor" : `plotcolor${seriesIndex + 1}`;
        const dashPattern = STROKE_STYLE_PATTERNS[series[seriesIndex].strokeStyle];
        const dashOption = dashPattern ? `, ${dashPattern}` : "";
        for (const segment of segments) {
            const coords = segment.map(point => `(${formatCoord(point.x)},${formatCoord(point.y)})`);
            curveLines.push(`\\draw[${colorName}, line width=1.2pt${dashOption}] plot coordinates {`);
            for (let i = 0; i < coords.length; i += 8) {
                curveLines.push(`    ${coords.slice(i, i + 8).join(" ")}`);
            }
            curveLines.push("};");
        }
    }
    if (hasVisibleCurve) {
        curveLines.push("\\end{scope}");
        lines.push(...curveLines);
    }

    const labelLines: string[] = [];
    let labelIndex = 0;
    for (let seriesIndex = 0; seriesIndex < series.length; seriesIndex++) {
        if (!series[seriesIndex].showFormula) {
            continue;
        }
        const colorName = seriesIndex === 0 ? "plotcolor" : `plotcolor${seriesIndex + 1}`;
        const labelY = height - 0.35 - labelIndex * 0.42;
        labelLines.push(
            `\\node[anchor=north west, inner sep=2pt, font=\\small, text=${colorName}] at ` +
            `(${formatCoord(0.35)},${formatCoord(labelY)}) {$${series[seriesIndex].label}$};`,
        );
        labelIndex++;
    }
    if (labelLines.length > 0) {
        lines.push("% Formula labels");
        lines.push(...labelLines);
    }

    const colorDefinitions = series.map((item, index) => {
        const colorName = index === 0 ? "plotcolor" : `plotcolor${index + 1}`;
        return `\\definecolor{${colorName}}{HTML}{${item.color}}`;
    });
    const tikz = [
        "\\documentclass[tikz,border=12pt]{standalone}",
        "\\usepackage{amsmath}",
        "\\usepackage{amssymb}",
        ...colorDefinitions,
        "\\begin{document}",
        "\\begin{tikzpicture}[line cap=round, line join=round]",
        ...lines,
        "\\end{tikzpicture}",
        "\\end{document}",
        "",
    ].join("\n");

    let warning: string | undefined;
    if (!hasVisibleCurve) {
        warning = "The curve has no visible points in the selected domain and range.";
    }
    return {tikz, warning};
}

export function convertFormulasToTikZ(options: MultiFormulaGraphOptions): FormulaGraphResult {
    try {
        validateBounds(options);
        const formulas = Array.isArray(options.formulas) ? options.formulas : [];
        if (formulas.length === 0) {
            throw new FormulaError("Enter at least one formula to plot.");
        }
        if (formulas.length > MAX_FORMULAS) {
            throw new FormulaError(`A maximum of ${MAX_FORMULAS} formulas is supported.`);
        }
        const preparedSeries: PreparedSeries[] = [];
        for (let index = 0; index < formulas.length; index++) {
            const entry = formulas[index];
            const formula = entry && typeof entry.formula === "string" ? entry.formula : "";
            if (!formula.trim()) {
                continue;
            }
            try {
                const prepared = prepareFormula(formula);
                const tokens = tokenize(prepared.expression);
                const expression = new Parser(tokens).parse();
                preparedSeries.push({
                    expression,
                    label: prepared.label,
                    color: normalizeColor(entry.color),
                    showFormula: Boolean(entry.showFormula),
                    strokeStyle: normalizeStrokeStyle(entry.strokeStyle),
                });
            } catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                throw new FormulaError(`Formula ${index + 1}: ${message}`);
            }
        }
        if (preparedSeries.length === 0) {
            throw new FormulaError("Enter a LaTeX formula to plot.");
        }
        const rendered = renderTikZ(preparedSeries, options);
        const result: FormulaGraphSuccess = {
            ok: true,
            tikz: rendered.tikz,
            label: preparedSeries[0].label,
            labels: preparedSeries.map(item => item.label),
        };
        if (rendered.warning) {
            result.warning = rendered.warning;
        }
        return result;
    } catch (error) {
        return {
            ok: false,
            error: error instanceof Error ? error.message : String(error),
        };
    }
}

export function convertFormulaToTikZ(options: FormulaGraphOptions): FormulaGraphResult {
    return convertFormulasToTikZ({
        formulas: [{
            formula: options.formula,
            color: options.color,
            showFormula: options.showFormula,
        }],
        xMin: options.xMin,
        xMax: options.xMax,
        yMin: options.yMin,
        yMax: options.yMax,
        showAxisNumbers: options.showAxisNumbers,
        showReferenceLines: options.showReferenceLines,
    });
}
