import { ShellAST } from ".";

/**
 * A static utility class for parsing shell scripts into an Abstract Syntax Tree (AST).
 * Handles tokenization, control flow parsing (if, while, for), and shell-specific expansions.
 * @hideconstructor
 */
export class ShellParser {
	static readonly KEYWORD_IF = "if";
	static readonly KEYWORD_THEN = "then";
	static readonly KEYWORD_ELIF = "elif";
	static readonly KEYWORD_ELSE = "else";
	static readonly KEYWORD_FI = "fi";
	static readonly KEYWORD_WHILE = "while";
	static readonly KEYWORD_FOR = "for";
	static readonly KEYWORD_DO = "do";
	static readonly KEYWORD_DONE = "done";
	static readonly KEYWORD_IN = "in";

	private static readonly COMMAND_KEYWORDS = [
		ShellParser.KEYWORD_IF,
		ShellParser.KEYWORD_THEN,
		ShellParser.KEYWORD_ELIF,
		ShellParser.KEYWORD_ELSE,
		ShellParser.KEYWORD_WHILE,
		ShellParser.KEYWORD_DO,
	];

	static readonly ARITHMETIC_PREFIX_TOKEN = "((";
	static readonly ARITHMETIC_SUFFIX_TOKEN = "))";

	private static readonly ALIAS_TOKEN_REGEX = new RegExp([
		String.raw`(?:\\.|'[^']*'|"(?:\\.|[^"\\])*"|\$\([^)]*\)|[^\s|&\\'"])+`,
		String.raw`\|\||&&|\|`,
		String.raw`\s+`,
	].join("|"), "g");

	/**
	 * Transforms a raw script string into a structured AST.
	 * @param script - The raw shell script string.
	 * @returns An array of AST nodes representing the script execution flow.
	 */
	public static parseScript(script: string, aliases?: Map<string, string>) {
		let lines = this.tokenize(script, { splitOnWhitespace: false, handleComments: true });
		if (aliases?.size) {
			lines = lines.flatMap((line) => this.tokenize(this.expandAliases(line, aliases), { splitOnWhitespace: false }));
		}
		return this.parseStatements(lines, 0, []).nodes;
	}

	private static expandAliases(line: string, aliases: ReadonlyMap<string, string>, seen: ReadonlySet<string> = new Set()): string {
		let atCommand = true;

		return line.replace(this.ALIAS_TOKEN_REGEX, (token) => {
			if (token.trim() === "")
				return token;

			if (token === "|" || token === "||" || token === "&&") {
				atCommand = true;
				return token;
			}

			if (!atCommand || this.COMMAND_KEYWORDS.includes(token))
				return token;

			atCommand = false;
			const value = seen.has(token) ? undefined : aliases.get(token);
			if (value === undefined)
				return token;

			atCommand = /\s$/.test(value);
			return this.expandAliases(value, aliases, new Set([...seen, token]));
		});
	}

	private static tokenizeLine(input: string): string[] {
		return this.tokenize(input, { splitOnWhitespace: true });
	}

	/**
	 * Splits an input string into tokens.
	 * @param input - The raw string to tokenize.
	 * @returns An array of trimmed, non-empty token strings.
	 */
	private static tokenize(input: string, { splitOnWhitespace, handleComments = false }: { splitOnWhitespace: boolean; handleComments?: boolean }): string[] {
		const tokens: string[] = [];
		let current = "";
		let inSingleQuote = false;
		let inDoubleQuote = false;
		let inComment = false;
		let parenthesisDepth = 0;
		let braceDepth = 0;
		let backtickDepth = 0;

		const flush = () => {
			if (current.trim())
				tokens.push(current.trim());
			current = "";
		};

		for (let i = 0; i < input.length; i++) {
			const char = input[i];

			if (inComment) {
				if (char === "\n") {
					inComment = false;
					flush();
				}
				continue;
			}

			if (char === "\\" && !inSingleQuote && i + 1 < input.length) {
				if (input[i + 1] === "\n") {
					i++;
				} else {
					current += char + input[i + 1];
					i++;
				}
				continue;
			}

			if (char === "'" && !inDoubleQuote && backtickDepth === 0) {
				inSingleQuote = !inSingleQuote;
			} else if (char === "\"" && !inSingleQuote && backtickDepth === 0) {
				inDoubleQuote = !inDoubleQuote;
			} else if (char === "`" && !inSingleQuote) {
				backtickDepth += backtickDepth > 0 ? -1 : 1;
			} else if (!inSingleQuote && !inDoubleQuote && backtickDepth === 0) {
				if (handleComments && char === "#" && (current.trim() === "" || current.endsWith(" "))) {
					inComment = true;
					continue;
				}

				if (char === "(")
					parenthesisDepth++;
				if (char === ")")
					parenthesisDepth--;
				if (char === "{" && input[i - 1] === "$")
					braceDepth++;
				if (char === "}" && braceDepth > 0)
					braceDepth--;
			}

			const isOutside = !inSingleQuote && !inDoubleQuote && backtickDepth === 0 && parenthesisDepth === 0 && braceDepth === 0;
			const isSplitChar = splitOnWhitespace ? char.trim() === "" : char === "\n" || char === ";";

			if (isOutside && isSplitChar) {
				flush();
			} else {
				current += char;
			}
		}

		flush();
		return tokens;
	}

	/**
	 * Iteratively parses lines into AST nodes until an end token is reached or lines run out.
	 * @param lines - The array of tokenized lines.
	 * @param startIndex - The index to start parsing from.
	 * @param endTokens - Tokens that signal the end of a block (e.g., `fi`, `done`).
	 * @returns An object containing the parsed nodes and the stopping context.
	 */
	private static parseStatements(lines: string[], startIndex: number, endTokens: string[]) {
		const nodes: ShellAST.Block = [];
		let index = startIndex;

		while (index < lines.length) {
			const line = lines[index];
			const tokens = this.tokenizeLine(line);
			const firstWord = tokens[0] ?? "";

			if (endTokens.includes(firstWord))
				return { nodes, nextIndex: index, endToken: firstWord };

			switch (firstWord) {
				case this.KEYWORD_IF: {
					const block = this.parseIf(lines, index);
					nodes.push(block.node);
					index = block.nextIndex;
					break;
				}
				case this.KEYWORD_WHILE: {
					const block = this.parseWhile(lines, index);
					nodes.push(block.node);
					index = block.nextIndex;
					break;
				}
				case this.KEYWORD_FOR: {
					const block = this.parseFor(lines, index);
					nodes.push(block.node);
					index = block.nextIndex;
					break;
				}
				case this.KEYWORD_THEN:
				case this.KEYWORD_DO: {
					if (tokens.length > 1) {
						lines[index] = line.substring(line.indexOf(tokens[1]));
					} else {
						index++;
					}
					break;
				}
				case "": {
					index++;
					break;
				}
				default: {
					const isArithmetic = line.startsWith(this.ARITHMETIC_PREFIX_TOKEN) && line.endsWith(this.ARITHMETIC_SUFFIX_TOKEN);
					const isAssignment = /^[a-zA-Z_][a-zA-Z0-9_]*(\+|-|\*|\/|%)?=/.test(line);

					if (isArithmetic) {
						const prefixLength = this.ARITHMETIC_PREFIX_TOKEN.length;
						const suffixLength = this.ARITHMETIC_SUFFIX_TOKEN.length;
						nodes.push(this.parseArithmetic(line.substring(prefixLength, line.length - suffixLength), false));
					} else if (isAssignment) {
						nodes.push(this.parseAssignment(line));
					} else {
						nodes.push(this.parseCommand(line));
					}
					index++;
				}
			}
		}

		return { nodes, nextIndex: index };
	}

	/**
	 * If `keyword` appears on `lines[index]` and has trailing content, rewrites the line to
	 * start at that content and returns the same index (so it gets re-processed). Otherwise
	 * advances past the keyword-only line and returns the incremented index.
	 */
	private static advancePastKeyword(lines: string[], index: number, keyword: string) {
		const tokens = this.tokenizeLine(lines[index]);
		const keywordIndex = tokens.indexOf(keyword);

		if (keywordIndex !== -1 && keywordIndex < tokens.length - 1) {
			lines[index] = lines[index].substring(lines[index].indexOf(tokens[keywordIndex + 1]));
			return index;
		}

		return index + 1;
	}

	/**
	 * Parses `if`/`elif`/`else` blocks into an {@link ShellAST.IfNode}.
	 * @param lines - The array of tokenized lines.
	 * @param startIndex - The line index where the `if` starts.
	 * @returns The generated {@link ShellAST.IfNode} and the index to resume parsing.
	 */
	private static parseIf(lines: string[], startIndex: number) {
		let index = startIndex;
		const rawCondition = lines[index].replace(/^if\s+/i, "").split(/;?\s+then(?:\s|$)/i)[0].trim();
		const condition = this.resolveCondition(rawCondition);

		index = this.advancePastKeyword(lines, index, this.KEYWORD_THEN);

		const thenResult = this.parseStatements(lines, index, [this.KEYWORD_ELIF, this.KEYWORD_ELSE, this.KEYWORD_FI]);
		const ifBranch: ShellAST.ConditionalBlockNode = { type: ShellAST.NodeType.ConditionalBlock, condition, thenBranch: thenResult.nodes };
		
		index = thenResult.nextIndex;
		let currentEndToken = thenResult.endToken;

		const elifBranches: ShellAST.ConditionalBlockNode[] = [];
		while (currentEndToken === this.KEYWORD_ELIF) {
			const result = this.parseElifBranch(lines, index);
			elifBranches.push(result.branch);
			index = result.nextIndex;
			currentEndToken = result.endToken;
		}

		let elseBranch: ShellAST.Block = [];
		if (currentEndToken === this.KEYWORD_ELSE) {
			const result = this.parseElseBranch(lines, index);
			elseBranch = result.nodes;
			index = result.nextIndex;
			currentEndToken = result.endToken;
		}

		const node: ShellAST.IfNode = { type: ShellAST.NodeType.If, ifBranch, elifBranches, elseBranch };

		if (currentEndToken === this.KEYWORD_FI) {
			const { redirections } = this.parseRedirections(this.tokenizeLine(lines[index]).slice(1));
			if (redirections.length)
				node.redirections = redirections;
			index++;
		}

		return { node, nextIndex: index };
	}

	/**
	 * Parses an `elif` branch, returning the branch data and the end token that stopped it.
	 */
	private static parseElifBranch(lines: string[], startIndex: number) {
		let index = startIndex;
		const rawCondition = lines[index].replace(/^elif\s+/i, "").split(/;?\s+then(?:\s|$)/i)[0].trim();
		const condition = this.resolveCondition(rawCondition);

		index = this.advancePastKeyword(lines, index, this.KEYWORD_THEN);

		const result = this.parseStatements(lines, index, [this.KEYWORD_ELIF, this.KEYWORD_ELSE, this.KEYWORD_FI]);
		const branch: ShellAST.ConditionalBlockNode = {
			type: ShellAST.NodeType.ConditionalBlock,
			condition,
			thenBranch: result.nodes,
		};

		return {
			branch,
			nextIndex: result.nextIndex,
			endToken: result.endToken,
		};
	}

	/**
	 * Parses an `else` branch of an `if` block, returning its body and the end token (`fi`).
	 */
	private static parseElseBranch(lines: string[], startIndex: number) {
		let index = startIndex;
		const tokens = this.tokenizeLine(lines[index]);

		if (tokens.length > 1) {
			lines[index] = lines[index].substring(lines[index].indexOf(tokens[1]));
		} else {
			index++;
		}

		const result = this.parseStatements(lines, index, [this.KEYWORD_FI]);
		return { nodes: result.nodes, nextIndex: result.nextIndex, endToken: result.endToken };
	}

	/**
	 * Parses a while-loop structure into a {@link ShellAST.WhileNode}.
	 * @param lines - The tokenized lines.
	 * @param startIndex - The line index where the `while` starts.
	 * @returns The generated {@link ShellAST.WhileNode} and next index.
	 */
	private static parseWhile(lines: string[], startIndex: number) {
		let index = startIndex;
		const rawCondition = lines[index].replace(/^while\s+/i, "").split(/;?\s+do(?:\s|$)/i)[0].trim();
		const condition = this.resolveCondition(rawCondition);

		index = this.advancePastKeyword(lines, index, this.KEYWORD_DO);

		const result = this.parseStatements(lines, index, [this.KEYWORD_DONE]);
		index = result.nextIndex;

		const node: ShellAST.WhileNode = { type: ShellAST.NodeType.While, condition, body: result.nodes };

		if (result.endToken === this.KEYWORD_DONE) {
			const { redirections } = this.parseRedirections(this.tokenizeLine(lines[index]).slice(1));
			if (redirections.length)
				node.redirections = redirections;
			index++;
		}

		return { node, nextIndex: index };
	}

	/**
	 * Parses a for-loop structure into a {@link ShellAST.ForNode}, extracting the iterator variable and items.
	 * @param lines - The tokenized lines.
	 * @param startIndex - The line index where the `for` starts.
	 * @returns The generated {@link ShellAST.ForNode} and next index.
	 */
	private static parseFor(lines: string[], startIndex: number) {
		const line = lines[startIndex];
		return /for\s*\(\(/.test(line)
			? this.parseForExpression(lines, startIndex)
			: this.parseForIn(lines, startIndex);
	}

	/**
	 * Converts an array of lines into a {@link ShellAST.ForExpressionNode}.
	 */
	private static parseForExpression(lines: string[], startIndex: number) {
		let index = startIndex;
		const line = lines[index];

		const match = line.match(/for\s*\(\(\s*(.*?)\s*\)\)/);
		if (!match)
			throw new Error(`Invalid arithmetic for loop syntax at: ${line}`);

		const parts = match[1].split(";").map((p) => p.trim()).filter(Boolean);
		
		const setup = this.parseArithmetic(parts[0] || "0", true);
		const condition = this.parseArithmetic(parts[1] || "1", true);
		const step = this.parseArithmetic(parts[2] || "0", true);

		index = this.advancePastKeyword(lines, index, this.KEYWORD_DO);

		const result = this.parseStatements(lines, index, [this.KEYWORD_DONE]);
		index = result.nextIndex;

		const node: ShellAST.ForExpressionNode = { 
			type: ShellAST.NodeType.ForExpression, 
			setup, 
			condition, 
			step, 
			body: result.nodes, 
		};

		if (result.endToken === this.KEYWORD_DONE) {
			const { redirections } = this.parseRedirections(this.tokenizeLine(lines[index]).slice(1));
			if (redirections.length)
				node.redirections = redirections;
			index++;
		}

		return { node, nextIndex: index };
	}

	/**
	 * Converts an array of lines into a {@link ShellAST.ForInNode}.
	 */
	private static parseForIn(lines: string[], startIndex: number) {
		let index = startIndex;
		const tokens = this.tokenizeLine(lines[index]);
		const variableName = tokens[1];
		const inIndex = tokens.indexOf(this.KEYWORD_IN);
		const doIndex = tokens.indexOf(this.KEYWORD_DO);

		const itemLimit = doIndex !== -1 ? doIndex : tokens.length;
		const items = inIndex !== -1
			? tokens.slice(inIndex + 1, itemLimit).map((item) => this.parseArgument(item.replace(/;$/, "")))
			: [];

		index = this.advancePastKeyword(lines, index, this.KEYWORD_DO);

		const result = this.parseStatements(lines, index, [this.KEYWORD_DONE]);
		index = result.nextIndex;

		const node: ShellAST.ForInNode = { 
			type: ShellAST.NodeType.ForIn, 
			variableName, 
			items, 
			body: result.nodes, 
		};

		if (result.endToken === this.KEYWORD_DONE) {
			const { redirections } = this.parseRedirections(this.tokenizeLine(lines[index]).slice(1));
			if (redirections.length)
				node.redirections = redirections;
			index++;
		}

		return { node, nextIndex: index };
	}

	/**
	 * Extracts redirection nodes from a sequence of tokens, returning the remaining 
	 * arguments and the extracted redirections.
	 */
	private static parseRedirections(tokens: string[]) {
		const args: string[] = [];
		const redirections: ShellAST.RedirectionNode[] = [];

		for (let i = 0; i < tokens.length; i++) {
			const token = tokens[i];
			const match = token.match(/^(\d+)?(>>|>|<|>&|<&)$/);

			if (match) {
				const fileDescriptor = match[1] ? parseInt(match[1]) : match[2].includes("<") ? 0 : 1;
				const operator = match[2] as ">" | ">>" | "<" | "<&" | ">&";
				const targetToken = tokens[++i];

				if (targetToken) {
					redirections.push({
						type: ShellAST.NodeType.Redirection,
						fileDescriptor,
						operator,
						target: this.parseArgument(targetToken),
					});
				}
			} else {
				args.push(token);
			}
		}

		return { args, redirections };
	}

	/**
	 * Converts a line into an {@link ShellAST.AssignmentNode}.
	 */
	private static parseAssignment(line: string): ShellAST.AssignmentNode {
		const assignmentIndex = line.indexOf("=");
		let name = line.substring(0, assignmentIndex).trim();
		const rawValue = line.substring(assignmentIndex + 1).trim();

		const operatorMatch = name.match(/(\+|-|\*|\/|%)$/);
		if (operatorMatch) {
			const operator = operatorMatch[0];
			name = name.slice(0, -1).trim();

			if (operator === "+") {
				return {
					type: ShellAST.NodeType.Assignment,
					name,
					value: this.parseArgument(`\${${name}}${rawValue}`),
				};
			} else {
				return {
					type: ShellAST.NodeType.Assignment,
					name,
					value: this.parseArgument(`$((\${${name}}${operator}${rawValue}))`),
				};
			}
		}

		return {
			type: ShellAST.NodeType.Assignment,
			name,
			value: this.parseArgument(rawValue),
		};
	}
	
	/**
	 * Converts an expression string into an {@link ShellAST.ArithmeticNode}.
	 */
	private static parseArithmetic(expression: string, isCondition: boolean): ShellAST.ArithmeticNode {
		return { 
			type: ShellAST.NodeType.Arithmetic,
			expression: expression.trim(),
			isCondition,
		};
	}

	/**
	 * Converts a condition string into an {@link ShellAST.ExecutableNode}.
	 */
	private static resolveCondition(rawCondition: string): ShellAST.ExecutableNode {
		const trimmed = rawCondition.trim();
		if (trimmed.startsWith(this.ARITHMETIC_PREFIX_TOKEN) && trimmed.endsWith(this.ARITHMETIC_SUFFIX_TOKEN)) {
			const prefixLength = this.ARITHMETIC_PREFIX_TOKEN.length;
			const suffixLength = this.ARITHMETIC_SUFFIX_TOKEN.length;
			const expression = trimmed.substring(prefixLength, trimmed.length - suffixLength).trim();
			return this.parseArithmetic(expression || "0", true);
		}
		return this.parseCommand(rawCondition);
	}

	private static splitByOperators<Operator extends string = string>(input: string, operators: Operator[]) {
		let inSingleQuote = false;
		let inDoubleQuote = false;
		let depth = 0;

		for (let i = input.length - 1; i >= 0; i--) {
			if (this.isEscaped(input, i))
				continue;

			const char = input[i];
		
			if (char === "'" && !inDoubleQuote) {
				inSingleQuote = !inSingleQuote;
			} else if (char === "\"" && !inSingleQuote) {
				inDoubleQuote = !inDoubleQuote;
			} else if (!inSingleQuote && !inDoubleQuote) {
				if (char === ")" || char === "}") depth++;
				if (char === "(" || char === "{") depth--;

				if (depth === 0) {
					for (const operator of operators) {
						if (input.substring(i - operator.length + 1, i + 1) === operator) {
							return {
								left: input.substring(0, i - operator.length + 1).trim(),
								operator,
								right: input.substring(i + 1).trim(),
							};
						}
					}
				}
			}
		}
		return null;
	}

	private static isEscaped(input: string, index: number) {
		let backslashes = 0;
		while (input[index - 1 - backslashes] === "\\") {
			backslashes++;
		}
		return backslashes % 2 === 1;
	}

	/**
	 * Converts an input string into a {@link ShellAST.ExecutableNode}.
	 */
	private static parseCommand(input: string): ShellAST.ExecutableNode {
		return this.parseLogical(input);
	}

	/**
	 * Converts an input string into a {@link ShellAST.ExecutableNode},
	 * that might contain logical operators.
	 */
	private static parseLogical(input: string): ShellAST.ExecutableNode {
		const split = this.splitByOperators(input, ["&&", "||"]);
		if (split) {
			return {
				type: ShellAST.NodeType.Logical,
				left: this.parseLogical(split.left),
				operator: split.operator,
				right: this.parseLogical(split.right),
			} satisfies ShellAST.LogicalNode;
		}
		return this.parsePipeline(input);
	}

	/**
	 * Converts an input string into a {@link ShellAST.ExecutableNode},
	 * that might contain pipes.
	 */
	private static parsePipeline(input: string): ShellAST.ExecutableNode {
		const split = this.splitByOperators(input, ["|"]);
		if (split) {
			const leftNode = this.parsePipeline(split.left);
			const rightNode = this.parseSimpleCommand(split.right);
		
			const commands: ShellAST.ExecutableNode[] = leftNode.type === ShellAST.NodeType.Pipeline 
				? [...leftNode.commands, rightNode]
				: [leftNode, rightNode];
		
			return { type: ShellAST.NodeType.Pipeline, commands } satisfies ShellAST.PipelineNode;
		}
		return this.parseSimpleCommand(input);
	}

	/**
	 * Converts an input string into a {@link ShellAST.CommandNode}.
	 */
	private static parseSimpleCommand(input: string): ShellAST.CommandNode {
		const tokens = this.tokenizeLine(input);
		const { args, redirections } = this.parseRedirections(tokens);

		const node: ShellAST.CommandNode = {
			type: ShellAST.NodeType.Command,
			args: args.map((token) => this.parseArgument(token)),
		};

		if (redirections.length)
			node.redirections = redirections;

		return node;
	}

	/**
	 * Converts an input string into a {@link ShellAST.ParameterExpansionNode}.
	 */
	private static parseParameterExpansion(input: string, startIndex: number) {
		const nextChar = input[startIndex + 1];

		if (nextChar === "{") {
			const closingIndex = input.indexOf("}", startIndex);
			if (closingIndex !== -1) {
				const content = input.substring(startIndex + 2, closingIndex);
				const operatorPattern = /^([^:-=?+]+)(?::([-=?+])(.*))?$/;
				const match = content.match(operatorPattern);

				if (match) {
					const name = match[1];
					const operator = match[2] as "-" | "=" | "+" | "?" | undefined;
					// eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
					const rawArgument = match[3] ?? "";

					const node: ShellAST.ParameterExpansionNode = {
						type: ShellAST.NodeType.ParameterExpansion,
						name,
						operator,
						argument: operator ? this.parseArgument(rawArgument) : undefined,
					};
					return { node, nextIndex: closingIndex + 1 };
				}

				const node: ShellAST.ParameterExpansionNode = {
					type: ShellAST.NodeType.ParameterExpansion,
					name: content,
				};
				return { node, nextIndex: closingIndex + 1 };
			}
		} else {
			let j = startIndex + 1;
			const firstChar = input[j];

			if (/[0-9?#$!*@-]/.test(firstChar))
				j++;
			else {
				while (j < input.length && /[a-zA-Z0-9_]/.test(input[j]))
					j++;
			}

			const node: ShellAST.ParameterExpansionNode = {
				type: ShellAST.NodeType.ParameterExpansion,
				name: input.substring(startIndex + 1, j),
			};
			return { node, nextIndex: j };
		}

		const fallbackNode: ShellAST.ParameterExpansionNode = {
			type: ShellAST.NodeType.ParameterExpansion,
			name: "",
		};
		return { node: fallbackNode, nextIndex: startIndex + 1 };
	}

	/**
	 * Converts an input string into an {@link ShellAST.ArithmeticExpansionNode}.
	 */
	private static parseArithmeticExpansion(input: string, startIndex: number) {
		let depth = 2;
		const prefixLength = 3;
		let j = startIndex + prefixLength;
		
		while (j < input.length && depth > 0) {
			if (input[j] === "(") depth++;
			if (input[j] === ")") depth--;
			j++;
		}
		
		const suffixLength = 2;
		const content = input.substring(startIndex + prefixLength, j - suffixLength);
		const node: ShellAST.ArithmeticExpansionNode = {
			type: ShellAST.NodeType.ArithmeticExpansion,
			content: this.parseArithmetic(content, false),
		};
		
		return { node, nextIndex: j };
	}

	/**
	 * Converts an input string into a {@link ShellAST.CommandSubstitutionNode}.
	 */
	private static parseCommandSubstitution(input: string, startIndex: number) {
		const isBacktick = input[startIndex] === "`";
		const prefixLength = isBacktick ? 1 : 2;
		let depth = 1;
		let j = startIndex + prefixLength;

		while (j < input.length && depth > 0) {
			if (isBacktick) {
				if (input[j] === "`") depth--;
			} else {
				if (input[j] === "(") depth++;
				if (input[j] === ")") depth--;
			}
			j++;
		}

		const node: ShellAST.CommandSubstitutionNode = {
			type: ShellAST.NodeType.CommandSubstitution,
			content: this.parseScript(input.substring(startIndex + prefixLength, j - 1)),
		};
		return { node, nextIndex: j };
	}

	/**
	 * Converts an input string into an {@link ShellAST.Argument}.
	 */
	public static parseArgument(input: string): ShellAST.Argument {
		const parts: ShellAST.Argument = [];
		let text = "";
		let inDoubleQuotes = false;
		let i = 0;

		const pushExpansion = (node: ShellAST.Argument[number], nextIndex: number) => {
			if (text) {
				parts.push(text);
				text = "";
			}

			parts.push(node);
			i = nextIndex;
		};

		while (i < input.length) {
			const char = input[i];
			const next = input.at(i + 1);

			if (char === "\\" && next !== undefined) {
				if (!inDoubleQuotes || "$`\"\\".includes(next)) {
					text += next;
					i += 2;
				} else {
					text += char;
					i++;
				}
			} else if (char === "'" && !inDoubleQuotes) {
				const end = input.indexOf("'", i + 1);
				text += input.substring(i + 1, end === -1 ? undefined : end);
				i = end === -1 ? input.length : end + 1;
			} else if (char === "\"") {
				inDoubleQuotes = !inDoubleQuotes;
				i++;
			} else if (char === "$" && next === "(") {
				const { node, nextIndex } = input[i + 2] === "("
					? this.parseArithmeticExpansion(input, i)
					: this.parseCommandSubstitution(input, i);
				pushExpansion(node, nextIndex);
			} else if (char === "$" && next !== undefined && (next === "{" || /[a-zA-Z_0-9?#$!*@-]/.test(next))) {
				const { node, nextIndex } = this.parseParameterExpansion(input, i);
				pushExpansion(node, nextIndex);
			} else if (char === "`") {
				const { node, nextIndex } = this.parseCommandSubstitution(input, i);
				pushExpansion(node, nextIndex);
			} else {
				text += char;
				i++;
			}
		}

		if (text)
			parts.push(text);

		return parts;
	}

	/**
	 * Expands braces in a shell argument (e.g., `"file{1..3}.txt"` or `"img.{jpg,png}"`).
	 * Supports nested expansion and numeric sequences.
	 * @param input - The raw string.
	 * @returns An array of strings with all permutations expanded.
	 */
	public static expandBraces(input: string): string[] {
		if (input.startsWith("'") || input.startsWith("\""))
			return [input];

		const braceMatch = input.match(/\{([^{}]+)\}/);
		if (!braceMatch)
			return [input];

		const [fullMatch, innerContent] = braceMatch;
		const prefix = input.slice(0, braceMatch.index);
		const suffix = input.slice((braceMatch.index ?? 0) + fullMatch.length);
		
		const sequenceMatch = innerContent.match(/^(\d+)\.\.(\d+)$/);
		if (sequenceMatch) {
			const start = parseInt(sequenceMatch[1]);
			const end = parseInt(sequenceMatch[2]);
			const step = start <= end ? 1 : -1;
			const expanded: string[] = [];

			for (let i = start; i !== end + step; i += step) {
				expanded.push(...this.expandBraces(`${prefix}${i}${suffix}`));
			}

			return expanded;
		}

		if (innerContent.includes(",")) {
			return innerContent
				.split(",")
				.flatMap((part) => this.expandBraces(`${prefix}${part}${suffix}`));
		}

		return [input];
	}
}