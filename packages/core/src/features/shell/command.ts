import { MaybePromise, Result } from "@prozilla-os/shared";
import { ShellContext } from "./shell";

/**
 * Represents a command-line flag or parameter.
 */
export interface Option {
	/** The full name of this option (e.g., `"all"` for `--all`). */
	long?: string;
	/** The single-character alias (e.g., `"a"` for `-a`). */
	short?: string;
	/** If defined, the shell expects a value to follow this option (e.g., "name" for `--file <name>`). */
	input?: string;
	/** The description of this option. */
	description?: string;
}

/**
 * The outcome of parsing flags out of an argument list.
 */
export interface ParsedOptions {
	/** Keys of the options that were present. (The option's shortest name is used). */
	options: string[];
	/** Values of options that take input. (Keyed by the option's shortest name). */
	inputs: Record<string, string>;
	/** The arguments left over once recognised flags and their values are removed. */
	remainingArgs: string[];
}

/**
 * Documentation metadata used by the `help` or `man` commands.
 */
export interface Manual {
	/** A brief one-line summary of what the command does. */
	purpose?: string;
	/** A string representing the syntax (e.g., `"ls [OPTION]... [FILE]..."`). */
	usage?: string;
	/** A detailed explanation of the command's behavior. */
	description?: string;
}

export type CommandOutput = number | undefined | void;
export type Execute = (args: string[], context: ShellContext) => MaybePromise<CommandOutput>;

export interface CommandContext extends ShellContext {
	args: string[];
	getArgument(index: number): string | undefined;
	error(error?: string | string[], exitCode?: number): Promise<number>
}

/**
 * Defines a shell command, including its execution logic, arguments requirements, and manual page.
 */
export class Command {
	#name?: string;
	#aliases: string[] = [];
	options: Option[] = [];
	manual?: Manual;
	requireArgs?: boolean;
	requireOptions?: boolean;
	stopAtOperand?: boolean;

	/**
	 * Parses flags and options out of an array of arguments, returning the collected options,
	 * input values and remaining arguments.
	 * @param args - The array of arguments to parse from.
	 */
	public parseOptions(args: string[]): Result<ParsedOptions, string> {
		const options: string[] = [];
		const inputs: Record<string, string> = {};
		const remainingArgs: string[] = [];

		for (let i = 0; i < args.length; i++) {
			const arg = args[i];

			if (arg === "--") {
				remainingArgs.push(...args.slice(i + 1));
				break;
			}

			if (!arg.startsWith("-")) {
				remainingArgs.push(arg);
				if (this.stopAtOperand) {
					remainingArgs.push(...args.slice(i + 1));
					break;
				}
				continue;
			}

			const isLongFlag = arg.startsWith("--");
			const prefix = isLongFlag ? "--" : "-";
			const keys = isLongFlag ? [arg.slice(2)] : arg.slice(1).split("");
			const unknownKeys: string[] = [];

			for (const key of keys) {
				const option = this.options.find((option) => isLongFlag ? option.long === key : option.short === key);
				if (!option) {
					unknownKeys.push(key);
					continue;
				}

				const optionKey = option.short ?? option.long ?? "";
				if (!options.includes(optionKey))
					options.push(optionKey);

				if (option.input) {
					const value = Result.nonNullOr(args[i + 1], `missing value for option '${prefix}${key}'`);
					if (value.isError())
						return Result.error(value.error);

					inputs[optionKey] = value.value;
					i++;
				}
			}

			if (unknownKeys.length === keys.length) {
				remainingArgs.push(arg);
			} else if (unknownKeys.length) {
				remainingArgs.push(prefix + unknownKeys.join(""));
			}
		}

		return Result.ok({ options, inputs, remainingArgs });
	}

	/**
	 * The core logic to run when the command is invoked.
	 */
	public execute: Execute = () => {};

	/**
	 * Sets the command name and initializes the default usage string if not already set.
	 */
	public setName(name?: string): this {
		this.#name = name;

		if (name && !this.manual?.usage) {
			if (!this.manual) this.manual = {};
			this.manual.usage = name;
		}

		return this;
	}

	public matches(name: string) {
		return this.name === name || this.aliases.includes(name);
	}

	public get name(): string {
		return this.#name ?? "";
	}

	public get aliases(): string[] {
		return this.#aliases;
	}

	public setHandler(handle: (execution: CommandContext) => MaybePromise<CommandOutput>): this {
		return this.setExecute(async (args, context) => await handle(context.toCommandContext(args)));
	}

	public setExecute(execute: Execute): this {
		this.execute = execute;
		return this;
	}

	public setRequireArgs(value: boolean): this {
		this.requireArgs = value;
		return this;
	}

	public setRequireOptions(value: boolean): this {
		this.requireOptions = value;
		return this;
	}

	public setStopAtOperand(value: boolean): this {
		this.stopAtOperand = value;
		return this;
	}

	public setManual({ purpose, usage, description }: Manual): this {
		this.manual = { purpose, usage, description };
		return this;
	}

	/**
	 * Registers a new option/flag for this command.
	 */
	public addOption(option: Option): this {
		this.options.push(option);
		return this;
	}

	/**
	 * Retrieves an option definition by either its short or long name.
	 */
	public getOption(key: string): Option | undefined {
		return this.options.find((option) => option.short === key || option.long === key);
	}

	public addAlias(alias: string): this {
		this.#aliases.push(alias);
		return this;
	}
}