import { proxy } from "valtio";
import { Shell, ShellAST } from ".";
import { VirtualFolder } from "../virtual-drive";
import { parseOptionalInteger } from "@prozilla-os/shared";

/**
 * Manages environment variabels for {@link Shell}.
 */
export class ShellEnvironment {
	public store: Record<string, string> = {};
	private parent: ShellEnvironment | null = null;
	private exportedKeys: Set<string> = new Set();
	#workingDirectory: VirtualFolder;
	#exitStatus?: number;
	#aliases = new Map<string, string>();

	static readonly USER = "USER";
	static readonly HOSTNAME = "HOSTNAME";
	static readonly WORKING_DIRECTORY = "PWD";
	static readonly PREVIOUS_WORKING_DIRECTORY = "OLDPWD";
	static readonly HOME = "HOME";
	static readonly PATH = "PATH";
	static readonly PROMPT = "PS1";
	static readonly SHELL = "SHELL";
	static readonly TERMINAL = "TERMINAL";

	static readonly EXIT_CODE = "?";
	static readonly ARGUMENT_COUNT = "#";
	static readonly PROCESS_ID = "$";

	/** Array of variables that should never be exported. */
	static readonly INTERNAL_VARS = [
		ShellEnvironment.EXIT_CODE,
		ShellEnvironment.ARGUMENT_COUNT,
		ShellEnvironment.PROCESS_ID,
		"!",
		"*",
		"@",
	];

	static readonly PATH_SEPARATOR = ":";

	constructor(initialVars: Record<string, string> = {}, workingDirectory: VirtualFolder, parent: ShellEnvironment | null = null) {
		this.store = proxy({
			[ShellEnvironment.EXIT_CODE]: "0",
			[ShellEnvironment.PROCESS_ID]: Math.floor(Math.random() * 100000).toString(),
			...initialVars,
		});
		this.#workingDirectory = workingDirectory;
		this.parent = parent;
		
		Object.keys(this.store).forEach((key) => {
			if (!ShellEnvironment.INTERNAL_VARS.includes(key)) {
				this.exportedKeys.add(key);
			}
		});
	}


	public get user(): string | undefined {
		return this.get(ShellEnvironment.USER);
	}

	public set user(value: string) {
		this.set(ShellEnvironment.USER, value);
	}

	public get hostname(): string | undefined {
		return this.get(ShellEnvironment.HOSTNAME);
	}

	public set hostname(value: string) {
		this.set(ShellEnvironment.HOSTNAME, value);
	}

	public get home(): string | undefined {
		return this.get(ShellEnvironment.HOME);
	}

	public set home(value: string) {
		this.set(ShellEnvironment.HOME, value);
	}

	public get path(): string | undefined {
		return this.get(ShellEnvironment.PATH);
	}

	public set path(value: string) {
		this.set(ShellEnvironment.PATH, value);
	}

	public get prompt(): string | undefined {
		return this.get(ShellEnvironment.PROMPT);
	}

	public set prompt(value: string) {
		this.set(ShellEnvironment.PROMPT, value);
	}

	public get(key: string): string | undefined {
		// eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
		return this.store[key] !== undefined ? this.store[key] : this.parent?.get(key);
	}

	public set(key: string, value: string, isExported: boolean = false) {
		this.store[key] = value;
		if (isExported)
			this.export(key);
	}

	/**
	 * Marks an existing variable as exported.
	 */
	public export(key: string) {
		if (!ShellEnvironment.INTERNAL_VARS.includes(key))
			this.exportedKeys.add(key);
	}

	/**
	 * Replaces variable placeholders in a string with their corresponding values based on a pre-parsed node.
	 * The expandedArgument must be pre-resolved by the interpreter to handle nested expansions.
	 */
	public expand(node: ShellAST.ParameterExpansionNode, expandedArgument = ""): string {
		const name = node.name;
		const operator = node.operator;

		const currentValue = this.get(name);
		const isUnsetOrNull = currentValue === undefined || currentValue === "";

		if (!operator)
			return currentValue ?? "";

		switch (operator) {
			case "-":
				return !isUnsetOrNull ? currentValue : expandedArgument;
			case "=":
				if (isUnsetOrNull) {
					this.set(name, expandedArgument);
					return expandedArgument;
				}
				return currentValue;
			case "+":
				return !isUnsetOrNull ? expandedArgument : "";
			case "?":
				if (isUnsetOrNull) {
					const message = expandedArgument || "parameter null or not set";
					throw new Error(`${name}: ${message}`);
				}
				return currentValue;
			default:
				return this.get(name) ?? "";
		}
	}

	/**
	 * Parses an assignment string (e.g., KEY=VALUE) and updates the environment.
	 * @returns `true` if the string was a valid assignment.
	 */
	public parseAssignment(input: string) {
		const match = input.match(/^([a-zA-Z_][a-zA-Z0-9_]*)=(.*)$/);
		if (match) {
			const key = match[1];
			const value = match[2].replace(/^["']|["']$/g, "");
			this.set(key, value, true);
			return true;
		}
		return false;
	}

	public forkProcess(commandName: string, args: string[]) {
		return new ShellEnvironment(this.exportedVariables, this.#workingDirectory)
			.setCommandArguments(commandName, args);
	}

	public async withCommandArguments<T>(args: string[], callback: () => Promise<T>){
		const commandName = this.name;
		const count = parseOptionalInteger(this.get("#"), 0);
		const previousArgs = Array.from({ length: count }, (_ignored, i) => this.get(String(i + 1)) ?? "");
		
		this.setCommandArguments(commandName, args);
		try {
			return await callback();
		} finally {
			this.setCommandArguments(commandName, previousArgs);
		}
	}

	public get name() {
		return this.get("0") ?? this.get(ShellEnvironment.SHELL) ?? Shell.NAME;
	}

	public setCommandArguments(commandName: string, args: string[]) {
		const previousCount = parseOptionalInteger(this.get("#"), 0);
		const joined = args.join(" ");

		this.set("0", commandName);
		this.set("#", args.length.toString());
		this.set("*", joined);
		this.set("@", joined);

		args.forEach((arg, i) => this.set((i + 1).toString(), arg));
		for (let i = args.length + 1; i <= previousCount; i++) {
			this.set(i.toString(), "");
		}

		return this;
	}

	public get workingDirectory() {
		return this.#workingDirectory;
	}

	public set workingDirectory(directory: VirtualFolder) {
		const path = directory.root ? "/" : directory.path;
		const previousPath = this.get(ShellEnvironment.WORKING_DIRECTORY);

		if (previousPath !== path) {
			this.set(ShellEnvironment.PREVIOUS_WORKING_DIRECTORY, previousPath ?? path);
			this.set(ShellEnvironment.WORKING_DIRECTORY, path);
		}

		this.#workingDirectory = directory;
	}

	/**
	 * Returns all folders in a colon-separated list of directories.
	 * @param path - The colon-separated list of directories.
	 * @returns All folders in the list.
	 */
	public async getPathFolders(path: string | undefined = this.path): Promise<VirtualFolder[]> {
		if (path === undefined)
			return [];

		const folders: VirtualFolder[] = [];
		await Promise.all(path.split(ShellEnvironment.PATH_SEPARATOR).map(async (entry) => {
			const folder = await this.#workingDirectory.navigateToFolder(entry === "" ? "." : entry);

			if (folder && !folders.includes(folder))
				folders.push(folder);
		}));

		return folders;
	}

	/**
	 * Returns only variables that are marked for export.
	 */
	public get exportedVariables(): Record<string, string> {
		const result: Record<string, string> = {};
		for (const key of this.exportedNames) {
			const value = this.get(key);
			if (value !== undefined)
				result[key] = value;
		}
		return result;
	}

	public get exportedNames(): Set<string> {
		return new Set([
			...this.parent?.exportedNames ?? [],
			...this.exportedKeys,
		]);
	}

	/**
	 * Returns all variables visible to this scope (including internal).
	 */
	public get variables(): Record<string, string> {
		return { ...this.parent?.variables, ...this.store };
	}

	public get exitStatus() {
		return this.#exitStatus;
	}

	public get isExiting() {
		return this.#exitStatus !== undefined;
	}

	public requestExit(status: number) {
		this.#exitStatus = (Math.trunc(status) % 256 + 256) % 256;
		return this.#exitStatus;
	}

	public get aliases(): Map<string, string> {
		return new Map([...this.parent?.aliases ?? [], ...this.#aliases]);
	}

	public getAlias(name: string): string | undefined {
		return this.#aliases.get(name) ?? this.parent?.getAlias(name);
	}

	public setAlias(name: string, value: string) {
		this.#aliases.set(name, value);
	}

	/**
	 * Creates a clone of this environment.
	 */
	public clone(): ShellEnvironment {
		const clone = new ShellEnvironment(this.variables, this.#workingDirectory);
		clone.exportedKeys = new Set(this.exportedNames);
		clone.#aliases = new Map(this.aliases);
		return clone;
	}

	/**
	 * Creates a fork of this environment, for child processes.
	 */
	public fork() {
		return new ShellEnvironment({}, this.#workingDirectory, this);
	}
}