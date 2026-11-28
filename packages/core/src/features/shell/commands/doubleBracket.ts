import { MaybePromise } from "@prozilla-os/shared";
import { EXIT_CODE } from "../../../constants";
import { VirtualFolder } from "../../virtual-drive";
import { Command } from "../command";
import { Shell } from "../shell";

const toExitCode = (result: boolean) => result ? EXIT_CODE.success : EXIT_CODE.generalError;

const UNARY_OPERATORS: Record<string, (value: string, workingDirectory: VirtualFolder) => MaybePromise<boolean>> = {
	"-z": (value) => value.length === 0,
	"-n": (value) => value.length > 0,
	"-f": async (value, workingDirectory) => (await workingDirectory.navigate(value))?.isFile() ?? false,
	"-d": async (value, workingDirectory) => (await workingDirectory.navigate(value))?.isFolder() ?? false,
	"-e": async (value, workingDirectory) => await workingDirectory.navigate(value) != null,
};

const BINARY_OPERATORS: Record<string, (left: string, right: string) => boolean> = {
	"=":   (left, right) => left === right,
	"==":  (left, right) => left === right,
	"!=":  (left, right) => left !== right,
	"-eq": (left, right) => Number(left) === Number(right),
	"-ne": (left, right) => Number(left) !== Number(right),
	"-lt": (left, right) => Number(left) <   Number(right),
	"-le": (left, right) => Number(left) <=  Number(right),
	"-gt": (left, right) => Number(left) >   Number(right),
	"-ge": (left, right) => Number(left) >=  Number(right),
};

class ConditionalParser {
	tokens: string[];
	index = 0;
	workingDirectory: VirtualFolder;

	constructor(tokens: string[], workingDirectory: VirtualFolder) {
		this.tokens = tokens;
		this.workingDirectory = workingDirectory;
	}

	async parse(): Promise<boolean> {
		return await this.parseOr();
	}

	async parseOr(): Promise<boolean> {
		let result = await this.parseAnd();
		while (this.tokens[this.index] === "||") {
			this.index++;
			result = await this.parseAnd() || result;
		}
		return result;
	}

	async parseAnd(): Promise<boolean> {
		let result = await this.parsePrimary();
		while (this.tokens[this.index] === "&&") {
			this.index++;
			result = await this.parsePrimary() && result;
		}
		return result;
	}

	async parsePrimary(): Promise<boolean> {
		const token = this.tokens[this.index++];

		if (token === "!") return !await this.parsePrimary();

		if (token === "(") {
			const result = this.parseOr();
			this.index++; // Skip ")"
			return result;
		}

		if (token in UNARY_OPERATORS) {
			const value = this.tokens[this.index++];
			return await UNARY_OPERATORS[token](value, this.workingDirectory);
		}

		const nextToken = this.tokens[this.index];
		if (nextToken in BINARY_OPERATORS) {
			this.index++;
			const right = this.tokens[this.index++];
			return BINARY_OPERATORS[nextToken](token, right);
		}

		return token.length > 0;
	}
}

export const doubleBracket = new Command()
	.setName("[[")
	.setRequireArgs(true)
	.setManual({
		purpose: "Evaluate a conditional expression",
		usage: "[[ expression ]]",
	})
	.setExecute(async function(this: Command, args, { stderr, workingDirectory }) {
		if (args.at(-1) !== "]]")
			return Shell.writeError(stderr, this.name, "missing `]]'");

		const tokens = args.slice(0, -1);
		if (tokens.length === 0) return EXIT_CODE.generalError;

		try {
			const result = await new ConditionalParser(tokens, workingDirectory).parse();
			return toExitCode(result);
		} catch {
			return EXIT_CODE.misuseOfBuiltins;
		}
	});