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
    lineWidth?: number;
}

export type StrokeStyle = "solid" | "long-dash" | "short-dash" | "mixed-dash";
export const DEFAULT_STROKE_STYLE: StrokeStyle = "solid";
export const DEFAULT_LINE_WIDTH = 1.2;
export const MIN_LINE_WIDTH = 0.2;
export const MAX_LINE_WIDTH = 5;
const STROKE_STYLE_PATTERNS: { [key: string]: string; } = {
    solid: "",
    "long-dash": "dash pattern=on 7pt off 3pt",
    "short-dash": "dash pattern=on 3.5pt off 1.5pt",
    "mixed-dash": "dash pattern=on 7pt off 3pt on 3.5pt off 1.5pt",
};
const PREVIEW_DASH_PATTERNS: { [key: string]: string; } = {
    solid: "",
    "long-dash": "0.247 0.106",
    "short-dash": "0.124 0.053",
    "mixed-dash": "0.247 0.106 0.124 0.053",
};

export interface FormulaSeriesOptions {
    formula: string;
    color: string;
    previewColor?: string;
    showFormula: boolean;
    strokeStyle?: StrokeStyle;
    lineWidth?: number;
    visible?: boolean;
    hidden?: boolean;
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
    previewSvg: string;
    label: string;
    labels?: string[];
    warning?: string;
}

export interface FormulaGraphFailure {
    ok: false;
    error: string;
}

export type FormulaGraphResult = FormulaGraphSuccess | FormulaGraphFailure;

export const MAX_FORMULAS = 15;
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
    | { kind: "variable"; name: "x" | "y"; }
    | { kind: "constant"; name: "pi" | "e"; }
    | { kind: "negate"; arg: ExprNode; }
    | { kind: "binary"; op: "+" | "-" | "*" | "/" | "^"; left: ExprNode; right: ExprNode; }
    | { kind: "call"; name: string; arg: ExprNode; base?: ExprNode; };

interface Token {
    kind:
        | "number"
        | "ident"
        | "command"
        | "op"
        | "lparen"
        | "rparen"
        | "lbrace"
        | "rbrace"
        | "lbracket"
        | "rbracket"
        | "comma";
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
        if (char === ",") {
            tokens.push({kind: "comma", value: char});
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

    parsePoint(): { x: ExprNode; y: ExprNode; } {
        if (this.tokens.length === 0) {
            throw new FormulaError("Enter a point to plot.");
        }
        this.expect("lparen", 'A point must start with "(".');
        const x = this.parseExpression();
        this.expect("comma", 'Expected "," between point coordinates.');
        const y = this.parseExpression();
        this.expect("rparen", 'Missing closing ")" in point.');
        if (!this.isAtEnd()) {
            throw new FormulaError(`Unexpected token "${this.peek().value}" in point.`);
        }
        return {x, y};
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
            if (token.value === "x" || token.value === "y") {
                return {kind: "variable", name: token.value};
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

function greatestCommonDivisor(a: number, b: number): number {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y) {
        const remainder = x % y;
        x = y;
        y = remainder;
    }
    return x || 1;
}

function approximateRational(value: number, maxDenominator: number): { numerator: number; denominator: number; } | null {
    if (!Number.isFinite(value)) {
        return null;
    }
    if (Math.abs(value - Math.round(value)) <= 1e-12) {
        return {numerator: Math.round(value), denominator: 1};
    }
    const sign = value < 0 ? -1 : 1;
    const target = Math.abs(value);
    let previousNumerator = 0;
    let numerator = 1;
    let previousDenominator = 1;
    let denominator = 0;
    let remainder = target;
    for (let iteration = 0; iteration < 32; iteration++) {
        const whole = Math.floor(remainder);
        const nextNumerator = whole * numerator + previousNumerator;
        const nextDenominator = whole * denominator + previousDenominator;
        if (nextDenominator > maxDenominator) {
            break;
        }
        if (Math.abs(nextNumerator / nextDenominator - target) <= 1e-10 * Math.max(1, target)) {
            const divisor = greatestCommonDivisor(nextNumerator, nextDenominator);
            return {numerator: sign * (nextNumerator / divisor), denominator: nextDenominator / divisor};
        }
        previousNumerator = numerator;
        numerator = nextNumerator;
        previousDenominator = denominator;
        denominator = nextDenominator;
        const fraction = remainder - whole;
        if (fraction <= 1e-12) {
            break;
        }
        remainder = 1 / fraction;
    }
    return null;
}

function realPower(base: number, exponent: number): number {
    if (base === 0) {
        return Math.pow(base, exponent);
    }
    if (base > 0) {
        return Math.pow(base, exponent);
    }
    if (Math.abs(exponent - Math.round(exponent)) <= 1e-12) {
        return Math.pow(base, Math.round(exponent));
    }
    const fraction = approximateRational(exponent, 100000);
    if (!fraction || fraction.denominator % 2 === 0) {
        return NaN;
    }
    const magnitude = Math.pow(-base, exponent);
    return Math.abs(fraction.numerator) % 2 === 0 ? magnitude : -magnitude;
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
                    return realPower(left, right);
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

function normalizeLatexLogBases(input: string): string {
    return input.replace(
        /\\log_(?!\{)([+-]?(?:\\[A-Za-z]+(?:\{[^{}]*\})*|[0-9]+(?:\.[0-9]+)?|[A-Za-z]))/g,
        (match, base: string) => {
            if (/^[A-Za-z0-9]$/.test(base)) {
                return match;
            }
            return `\\log_{${base}}`;
        },
    );
}

function isPointTokenExpression(tokens: Token[]): boolean {
    if (tokens.length < 5 || tokens[0].kind !== "lparen" || tokens[tokens.length - 1].kind !== "rparen") {
        return false;
    }
    let parens = 0;
    let braces = 0;
    let brackets = 0;
    for (let index = 0; index < tokens.length; index++) {
        const kind = tokens[index].kind;
        if (kind === "lparen") {
            parens++;
        } else if (kind === "rparen") {
            parens--;
            if (parens === 0 && index !== tokens.length - 1) {
                return false;
            }
        } else if (kind === "lbrace") {
            braces++;
        } else if (kind === "rbrace") {
            braces--;
        } else if (kind === "lbracket") {
            brackets++;
        } else if (kind === "rbracket") {
            brackets--;
        } else if (kind === "comma" && parens === 1 && braces === 0 && brackets === 0) {
            return true;
        }
    }
    return false;
}

function validateVariables(node: ExprNode, allowed: "x" | "y" | null): void {
    switch (node.kind) {
        case "variable":
            if (allowed && node.name === allowed) {
                return;
            }
            if (allowed) {
                throw new FormulaError(`Unsupported variable "${node.name}". Use ${allowed} as the variable.`);
            }
            throw new FormulaError(`Unsupported variable "${node.name}". Use a constant expression for coordinates.`);
        case "negate":
            validateVariables(node.arg, allowed);
            return;
        case "binary":
            validateVariables(node.left, allowed);
            validateVariables(node.right, allowed);
            return;
        case "call":
            validateVariables(node.arg, allowed);
            if (node.base) {
                validateVariables(node.base, allowed);
            }
            return;
    }
}

interface ParsedFormula {
    kind: "functionX" | "functionY" | "point";
    expression?: ExprNode;
    point?: { x: ExprNode; y: ExprNode; };
    expressionSource: string;
    rawLabel: string;
}

function parseFormulaInput(input: string): ParsedFormula {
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
    let kind: ParsedFormula["kind"] = "functionX";
    let expressionSource = source;
    if (firstEquals >= 0) {
        if (firstEquals !== lastEquals) {
            throw new FormulaError("Only one '=' is supported. Enter a single function of x.");
        }
        const leftSide = source.slice(0, firstEquals).trim();
        expressionSource = source.slice(firstEquals + 1).trim();
        if (!expressionSource) {
            throw new FormulaError("Enter an expression after '='.");
        }
        if (/^(?:y|f\s*\(\s*x\s*\)|g\s*\(\s*x\s*\)|h\s*\(\s*x\s*\))$/i.test(leftSide)) {
            kind = "functionX";
        } else if (/^x$/.test(leftSide)) {
            kind = "functionY";
        } else {
            throw new FormulaError(
                "Unsupported equation. Use y = ..., f(x) = ..., or x = ... with a function of the variable.",
            );
        }
    } else {
        const tokens = tokenize(source);
        if (isPointTokenExpression(tokens)) {
            const point = new Parser(tokens).parsePoint();
            validateVariables(point.x, null);
            validateVariables(point.y, null);
            return {
                kind: "point",
                point,
                expressionSource: source,
                rawLabel: source,
            };
        }
    }

    const tokens = tokenize(expressionSource);
    if (kind === "functionY") {
        const expression = new Parser(tokens).parse();
        validateVariables(expression, "y");
        return {
            kind,
            expression,
            expressionSource,
            rawLabel: source,
        };
    }
    const expression = new Parser(tokens).parse();
    validateVariables(expression, "x");
    return {
        kind: "functionX",
        expression,
        expressionSource,
        rawLabel: source,
    };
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

function formatPreviewCoord(value: number): string {
    if (!Number.isFinite(value)) {
        return "0";
    }
    const rounded = Math.round(value * 100) / 100;
    return String(rounded === 0 ? 0 : rounded);
}

function formatPreviewMetric(value: number): string {
    if (!Number.isFinite(value)) {
        return "0";
    }
    return String(Number(value.toFixed(4)));
}

function escapeXml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

const SUPERSCRIPT_CHARS: { [key: string]: string; } = {
    "0": "⁰",
    "1": "¹",
    "2": "²",
    "3": "³",
    "4": "⁴",
    "5": "⁵",
    "6": "⁶",
    "7": "⁷",
    "8": "⁸",
    "9": "⁹",
    "-": "⁻",
    "+": "⁺",
};

function formatPreviewTickNumber(value: number, step: number): string {
    return formatTickNumber(value, step)
        .replace(/\\times/g, "×")
        .replace(/\^\{([^}]+)\}/g, (_, exponent: string) => {
            return exponent.split("").map(char => SUPERSCRIPT_CHARS[char] || char).join("");
        });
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

export function normalizeLineWidth(value: unknown, fallback: number = DEFAULT_LINE_WIDTH): number {
    if (typeof value === "string" && value.trim() === "") {
        return fallback;
    }
    const numeric = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(numeric)) {
        return fallback;
    }
    const clamped = Math.min(MAX_LINE_WIDTH, Math.max(MIN_LINE_WIDTH, numeric));
    return Number(clamped.toFixed(2));
}

interface PreparedSeries {
    kind: "functionX" | "functionY" | "point";
    expression?: ExprNode;
    point?: { x: ExprNode; y: ExprNode; };
    label: string;
    color: string;
    previewColor: string;
    showFormula: boolean;
    strokeStyle: StrokeStyle;
    lineWidth: number;
}

interface VisiblePoint {
    x: number;
    y: number;
    canvas: CanvasPoint;
}

const LABEL_ROWS = 5;

function labelPosition(index: number, width: number): { x: number; y: number; } {
    return {
        x: 0.35 + Math.floor(index / LABEL_ROWS) * (width / 3),
        y: index % LABEL_ROWS,
    };
}

function pointRadiusFor(lineWidth: number): number {
    return normalizeLineWidth(lineWidth) * 2;
}

function buildPreviewSvg(params: {
    series: PreparedSeries[];
    options: MultiFormulaGraphOptions;
    seriesSegments: CanvasPoint[][][];
    seriesPoints: (VisiblePoint | null)[];
    xTicks: number[];
    yTicks: number[];
    xStep: number;
    yStep: number;
    width: number;
    height: number;
    mapX: (x: number) => number;
    mapY: (y: number) => number;
}): string {
    const {
        series,
        options,
        seriesSegments,
        seriesPoints,
        xTicks,
        yTicks,
        xStep,
        yStep,
        width,
        height,
        mapX,
        mapY,
    } = params;
    const padLeft = 0.75;
    const padRight = 0.3;
    const padTop = 0.25;
    const padBottom = 0.55;
    const toSvgY = (y: number) => height - y;
    const xAxisValue = options.yMin <= 0 && options.yMax >= 0 ? 0 : options.yMin > 0 ? options.yMin : options.yMax;
    const yAxisValue = options.xMin <= 0 && options.xMax >= 0 ? 0 : options.xMin > 0 ? options.xMin : options.xMax;
    const axisY = mapY(xAxisValue);
    const axisX = mapX(yAxisValue);
    const axisSvgY = toSvgY(axisY);
    const parts: string[] = [];
    parts.push(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-padLeft} ${-padTop} ${width + padLeft + padRight} ${
            height + padTop + padBottom
        }" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">`,
    );
    parts.push(
        `<defs><clipPath id="f2t-preview-clip"><rect x="0" y="0" width="${width}" height="${height}"></rect></clipPath>` +
            "<marker id=\"f2t-preview-arrow\" viewBox=\"0 0 10 10\" refX=\"9\" refY=\"5\" markerUnits=\"userSpaceOnUse\" " +
            "markerWidth=\"0.32\" markerHeight=\"0.32\" orient=\"auto-start-reverse\">" +
            "<path d=\"M 0 0 L 10 5 L 0 10 z\" class=\"f2t-preview-arrowhead\"></path></marker></defs>",
    );
    if (options.showReferenceLines) {
        parts.push("<g class=\"f2t-preview-grid\">");
        for (const value of xTicks) {
            const px = formatPreviewCoord(mapX(value));
            parts.push(`<line x1="${px}" y1="0" x2="${px}" y2="${height}" stroke-width="0.014"></line>`);
        }
        for (const value of yTicks) {
            const py = formatPreviewCoord(toSvgY(mapY(value)));
            parts.push(`<line x1="0" y1="${py}" x2="${width}" y2="${py}" stroke-width="0.014"></line>`);
        }
        parts.push("</g>");
    }
    parts.push("<g class=\"f2t-preview-axes\">");
    parts.push(
        `<line x1="0" y1="${formatPreviewCoord(axisSvgY)}" x2="${width}" y2="${formatPreviewCoord(axisSvgY)}" ` +
            "stroke-width=\"0.03\" marker-end=\"url(#f2t-preview-arrow)\"></line>",
    );
    parts.push(
        `<line x1="${formatPreviewCoord(axisX)}" y1="${height}" x2="${formatPreviewCoord(axisX)}" y2="0" ` +
            "stroke-width=\"0.03\" marker-end=\"url(#f2t-preview-arrow)\"></line>",
    );
    parts.push(
        `<text x="${formatPreviewCoord(width + 0.04)}" y="${formatPreviewCoord(axisSvgY + 0.34)}" ` +
            "font-size=\"0.27\" font-style=\"italic\" class=\"f2t-preview-axis-label\">x</text>",
    );
    parts.push(
        `<text x="${formatPreviewCoord(axisX - 0.08)}" y="0.3" text-anchor="end" ` +
            "font-size=\"0.27\" font-style=\"italic\" class=\"f2t-preview-axis-label\">y</text>",
    );
    parts.push("</g>");
    const xLabelAbove = axisY > height * 0.82;
    const xLabelY = xLabelAbove ? axisSvgY - 0.26 : axisSvgY + 0.38;
    const yLabelOnLeft = axisX < width * 0.82;
    parts.push("<g class=\"f2t-preview-ticks\">");
    for (const value of xTicks) {
        const x = formatPreviewCoord(mapX(value));
        parts.push(
            `<line x1="${x}" y1="${formatPreviewCoord(axisSvgY - 0.08)}" x2="${x}" y2="${
                formatPreviewCoord(axisSvgY + 0.08)
            }" stroke-width="0.018"></line>`,
        );
        if (options.showAxisNumbers && value !== 0) {
            parts.push(
                `<text x="${x}" y="${formatPreviewCoord(xLabelY)}" text-anchor="middle" font-size="0.21" ` +
                    `class="f2t-preview-tick-label">${formatPreviewTickNumber(value, xStep)}</text>`,
            );
        }
    }
    for (const value of yTicks) {
        const tickY = toSvgY(mapY(value));
        const y = formatPreviewCoord(tickY);
        parts.push(
            `<line x1="${formatPreviewCoord(axisX - 0.08)}" y1="${y}" x2="${
                formatPreviewCoord(axisX + 0.08)
            }" y2="${y}" stroke-width="0.018"></line>`,
        );
        if (options.showAxisNumbers && value !== 0) {
            const labelX = yLabelOnLeft ? axisX - 0.16 : axisX + 0.16;
            parts.push(
                `<text x="${formatPreviewCoord(labelX)}" y="${formatPreviewCoord(tickY + 0.08)}" ` +
                    `text-anchor="${yLabelOnLeft ? "end" : "start"}" font-size="0.21" ` +
                    `class="f2t-preview-tick-label">${formatPreviewTickNumber(value, yStep)}</text>`,
            );
        }
    }
    parts.push("</g>");
    const hasPreviewGeometry = seriesSegments.some(segments => segments.length > 0) ||
        seriesPoints.some(point => Boolean(point));
    if (hasPreviewGeometry) {
        parts.push("<g class=\"f2t-preview-curves\" clip-path=\"url(#f2t-preview-clip)\">");
        for (let index = 0; index < series.length; index++) {
            const segments = seriesSegments[index];
            if (segments && segments.length > 0) {
                const pathData = segments.map(segment => {
                    return segment.map((point, pointIndex) => {
                        return `${pointIndex === 0 ? "M" : "L"}${formatPreviewCoord(point.x)} ${
                            formatPreviewCoord(toSvgY(point.y))
                        }`;
                    }).join(" ");
                }).join(" ");
                const dashPattern = PREVIEW_DASH_PATTERNS[series[index].strokeStyle];
                const dashAttribute = dashPattern ? ` stroke-dasharray="${dashPattern}"` : "";
                const strokeWidth = formatPreviewMetric(normalizeLineWidth(series[index].lineWidth) * 0.035);
                parts.push(
                    `<path d="${pathData}" fill="none" stroke="#${series[index].previewColor}" ` +
                        `stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"${dashAttribute}></path>`,
                );
            }
            const visiblePoint = seriesPoints[index];
            if (visiblePoint) {
                const radius = formatPreviewMetric(pointRadiusFor(series[index].lineWidth) * 0.035);
                parts.push(
                    `<circle cx="${formatPreviewCoord(visiblePoint.canvas.x)}" cy="${
                        formatPreviewCoord(toSvgY(visiblePoint.canvas.y))
                    }" r="${radius}" fill="#${series[index].previewColor}"></circle>`,
                );
            }
        }
        parts.push("</g>");
    }
    const labelParts: string[] = [];
    let labelIndex = 0;
    for (let index = 0; index < series.length; index++) {
        if (!series[index].showFormula) {
            continue;
        }
        const position = labelPosition(labelIndex, width);
        const labelY = 0.35 + position.y * 0.42;
        labelParts.push(
            `<text x="${formatPreviewCoord(position.x)}" y="${formatPreviewCoord(labelY + 0.2)}" fill="#${
                series[index].previewColor
            }" ` +
                `font-size="0.26" font-style="italic" class="f2t-preview-formula-label">${
                    escapeXml(series[index].label)
                }</text>`,
        );
        labelIndex++;
    }
    if (labelParts.length > 0) {
        parts.push("<g class=\"f2t-preview-labels\">", ...labelParts, "</g>");
    }
    parts.push("</svg>");
    return parts.join("");
}

function renderTikZ(
    series: PreparedSeries[],
    options: MultiFormulaGraphOptions,
): { tikz: string; previewSvg: string; warning?: string; } {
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

    interface ParamSample {
        t: number;
        value: number;
    }

    const refineUndefinedTransition = (
        undefinedT: number,
        finiteT: number,
        evaluateAt: (t: number) => number,
        valueMin: number,
        valueMax: number,
    ): ParamSample[] => {
        const refined: ParamSample[] = [];
        const direction = finiteT - undefinedT;
        const maxDepth = 42;
        for (let depth = 1; depth <= maxDepth; depth++) {
            const t = undefinedT + direction / Math.pow(2, depth);
            const value = evaluateAt(t);
            if (!Number.isFinite(value)) {
                break;
            }
            refined.push({t, value});
            if (value < valueMin || value > valueMax) {
                break;
            }
            if (t === undefinedT) {
                break;
            }
        }
        refined.sort((left, right) => left.t - right.t);
        return refined;
    };

    const sampleParametric = (params: {
        evaluateAt: (t: number) => number;
        tMin: number;
        tMax: number;
        valueMin: number;
        valueMax: number;
        mapPoint: (t: number, value: number) => CanvasPoint;
        mapValue: (value: number) => number;
        jumpThreshold: number;
    }): CanvasPoint[][] => {
        const {
            evaluateAt,
            tMin,
            tMax,
            valueMin,
            valueMax,
            mapPoint,
            mapValue,
            jumpThreshold,
        } = params;
        const inValueRange = (value: number) => value >= valueMin && value <= valueMax;
        const regular: ParamSample[] = [];
        for (let i = 0; i <= samples; i++) {
            const t = tMin + (tMax - tMin) * (i / samples);
            regular.push({t, value: evaluateAt(t)});
        }
        const allSamples: ParamSample[] = [];
        for (let i = 0; i < regular.length; i++) {
            const currentSample = regular[i];
            if (i > 0) {
                const previousSample = regular[i - 1];
                const previousFinite = Number.isFinite(previousSample.value);
                const currentFinite = Number.isFinite(currentSample.value);
                if (previousFinite !== currentFinite) {
                    const undefinedSample = previousFinite ? currentSample : previousSample;
                    const finiteSample = previousFinite ? previousSample : currentSample;
                    allSamples.push(
                        ...refineUndefinedTransition(
                            undefinedSample.t,
                            finiteSample.t,
                            evaluateAt,
                            valueMin,
                            valueMax,
                        ),
                    );
                }
            }
            allSamples.push(currentSample);
        }
        const boundaryIntersection = (from: ParamSample, to: ParamSample): CanvasPoint | null => {
            if (from.value === to.value) {
                return null;
            }
            const outside = inValueRange(from.value) ? to : from;
            const boundaryValue = outside.value < valueMin ? valueMin : valueMax;
            const fraction = (boundaryValue - from.value) / (to.value - from.value);
            if (!Number.isFinite(fraction) || fraction < 0 || fraction > 1) {
                return null;
            }
            return mapPoint(from.t + (to.t - from.t) * fraction, boundaryValue);
        };
        const segments: CanvasPoint[][] = [];
        let current: CanvasPoint[] = [];
        const flush = () => {
            if (current.length >= 2) {
                segments.push(current);
            }
            current = [];
        };
        let previous: ParamSample | null = null;
        for (const sample of allSamples) {
            const value = sample.value;
            if (!Number.isFinite(value)) {
                flush();
                previous = null;
                continue;
            }
            const point = mapPoint(sample.t, value);
            if (inValueRange(value)) {
                if (previous && !inValueRange(previous.value)) {
                    const boundary = boundaryIntersection(previous, sample);
                    if (
                        boundary && current.length === 0 &&
                        (Math.abs(boundary.x - point.x) > 1e-9 || Math.abs(boundary.y - point.y) > 1e-9)
                    ) {
                        current.push(boundary);
                    }
                }
                if (previous && inValueRange(previous.value) && current.length > 0) {
                    if (Math.abs(mapValue(value) - mapValue(previous.value)) > jumpThreshold) {
                        flush();
                    }
                }
                current.push(point);
            } else if (previous && inValueRange(previous.value)) {
                const boundary = boundaryIntersection(previous, sample);
                if (boundary) {
                    const last = current[current.length - 1];
                    if (!last || Math.abs(boundary.x - last.x) > 1e-9 || Math.abs(boundary.y - last.y) > 1e-9) {
                        current.push(boundary);
                    }
                }
                flush();
            }
            previous = sample;
        }
        flush();
        return segments;
    };

    const sampleSeries = (item: PreparedSeries): CanvasPoint[][] => {
        if (item.kind === "point" || !item.expression) {
            return [];
        }
        const expression = item.expression;
        if (item.kind === "functionY") {
            return sampleParametric({
                evaluateAt: y => evaluate(expression, y),
                tMin: options.yMin,
                tMax: options.yMax,
                valueMin: options.xMin,
                valueMax: options.xMax,
                mapPoint: (y, x) => ({x: mapX(x), y: mapY(y)}),
                mapValue: mapX,
                jumpThreshold: width * 0.65,
            });
        }
        return sampleParametric({
            evaluateAt: x => evaluate(expression, x),
            tMin: options.xMin,
            tMax: options.xMax,
            valueMin: options.yMin,
            valueMax: options.yMax,
            mapPoint: (x, y) => ({x: mapX(x), y: mapY(y)}),
            mapValue: mapY,
            jumpThreshold: height * 0.65,
        });
    };

    const seriesSegments = series.map(item => sampleSeries(item));
    const seriesPoints: (VisiblePoint | null)[] = series.map(item => {
        if (item.kind !== "point" || !item.point) {
            return null;
        }
        const x = evaluate(item.point.x, 0);
        const y = evaluate(item.point.y, 0);
        if (!Number.isFinite(x) || !Number.isFinite(y)) {
            return null;
        }
        if (x < options.xMin || x > options.xMax || y < options.yMin || y > options.yMax) {
            return null;
        }
        return {x, y, canvas: {x: mapX(x), y: mapY(y)}};
    });
    let hasVisibleContent = seriesPoints.some(point => Boolean(point));
    const curveLines: string[] = [];
    let curvesOpened = false;
    for (let seriesIndex = 0; seriesIndex < series.length; seriesIndex++) {
        const segments = seriesSegments[seriesIndex];
        if (segments.length === 0) {
            continue;
        }
        hasVisibleContent = true;
        if (!curvesOpened) {
            curveLines.push("% Curves");
            curveLines.push("\\begin{scope}");
            curveLines.push(`\\clip (0,0) rectangle (${formatCoord(width)},${formatCoord(height)});`);
            curvesOpened = true;
        }
        const colorName = seriesIndex === 0 ? "plotcolor" : `plotcolor${seriesIndex + 1}`;
        const dashPattern = STROKE_STYLE_PATTERNS[series[seriesIndex].strokeStyle];
        const dashOption = dashPattern ? `, ${dashPattern}` : "";
        const lineWidth = formatCoord(normalizeLineWidth(series[seriesIndex].lineWidth));
        for (const segment of segments) {
            const coords = segment.map(point => `(${formatCoord(point.x)},${formatCoord(point.y)})`);
            curveLines.push(`\\draw[${colorName}, line width=${lineWidth}pt${dashOption}] plot coordinates {`);
            for (let i = 0; i < coords.length; i += 8) {
                curveLines.push(`    ${coords.slice(i, i + 8).join(" ")}`);
            }
            curveLines.push("};");
        }
    }
    if (curvesOpened) {
        curveLines.push("\\end{scope}");
        lines.push(...curveLines);
    }
    const pointLines: string[] = [];
    for (let seriesIndex = 0; seriesIndex < series.length; seriesIndex++) {
        const visiblePoint = seriesPoints[seriesIndex];
        if (!visiblePoint) {
            continue;
        }
        const colorName = seriesIndex === 0 ? "plotcolor" : `plotcolor${seriesIndex + 1}`;
        const radius = formatCoord(pointRadiusFor(series[seriesIndex].lineWidth));
        pointLines.push(
            `\\fill[${colorName}] (${formatCoord(visiblePoint.canvas.x)},${
                formatCoord(visiblePoint.canvas.y)
            }) circle (${radius}pt);`,
        );
    }
    if (pointLines.length > 0) {
        lines.push("% Points");
        lines.push(...pointLines);
    }

    const labelLines: string[] = [];
    let labelIndex = 0;
    for (let seriesIndex = 0; seriesIndex < series.length; seriesIndex++) {
        if (!series[seriesIndex].showFormula) {
            continue;
        }
        const colorName = seriesIndex === 0 ? "plotcolor" : `plotcolor${seriesIndex + 1}`;
        const position = labelPosition(labelIndex, width);
        const labelY = height - 0.35 - position.y * 0.42;
        labelLines.push(
            `\\node[anchor=north west, inner sep=2pt, font=\\small, text=${colorName}] at ` +
            `(${formatCoord(position.x)},${formatCoord(labelY)}) {$${series[seriesIndex].label}$};`,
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

    const previewSvg = buildPreviewSvg({
        series,
        options,
        seriesSegments,
        seriesPoints,
        xTicks,
        yTicks,
        xStep,
        yStep,
        width,
        height,
        mapX,
        mapY,
    });

    let warning: string | undefined;
    if (!hasVisibleContent) {
        warning = "The curve has no visible points in the selected domain and range.";
    }
    return {tikz, previewSvg, warning};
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
        interface PendingSeries extends ParsedFormula {
            color: string;
            previewColor: string;
            showFormula: boolean;
            strokeStyle: StrokeStyle;
            lineWidth: number;
        }
        const pendingSeries: PendingSeries[] = [];
        for (let index = 0; index < formulas.length; index++) {
            const entry = formulas[index];
            if (entry && (entry.visible === false || entry.hidden === true)) {
                continue;
            }
            const formula = entry && typeof entry.formula === "string" ? entry.formula : "";
            if (!formula.trim()) {
                continue;
            }
            try {
                const parsed = parseFormulaInput(formula);
                pendingSeries.push({
                    ...parsed,
                    color: normalizeColor(entry.color),
                    previewColor: normalizeColor(entry.previewColor || entry.color),
                    showFormula: Boolean(entry.showFormula),
                    strokeStyle: normalizeStrokeStyle(entry.strokeStyle),
                    lineWidth: normalizeLineWidth(entry.lineWidth),
                });
            } catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                throw new FormulaError(`Formula ${index + 1}: ${message}`);
            }
        }
        const preparedSeries: PreparedSeries[] = [];
        let functionIndex = 0;
        for (const pending of pendingSeries) {
            let label: string;
            if (pending.kind === "functionX") {
                const functionName = functionIndex === 0
                    ? "f(x)"
                    : functionIndex < 10
                    ? `f_${functionIndex}(x)`
                    : `f_{${functionIndex}}(x)`;
                label = `${functionName} = ${normalizeLatexLogBases(pending.expressionSource)}`;
                functionIndex++;
            } else {
                label = normalizeLatexLogBases(pending.rawLabel);
            }
            preparedSeries.push({
                kind: pending.kind,
                expression: pending.expression,
                point: pending.point,
                label,
                color: pending.color,
                previewColor: pending.previewColor,
                showFormula: pending.showFormula,
                strokeStyle: pending.strokeStyle,
                lineWidth: pending.lineWidth,
            });
        }
        if (preparedSeries.length === 0) {
            throw new FormulaError("Enter a LaTeX formula to plot.");
        }
        const rendered = renderTikZ(preparedSeries, options);
        const result: FormulaGraphSuccess = {
            ok: true,
            tikz: rendered.tikz,
            previewSvg: rendered.previewSvg,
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
            lineWidth: options.lineWidth,
        }],
        xMin: options.xMin,
        xMax: options.xMax,
        yMin: options.yMin,
        yMax: options.yMax,
        showAxisNumbers: options.showAxisNumbers,
        showReferenceLines: options.showReferenceLines,
    });
}
