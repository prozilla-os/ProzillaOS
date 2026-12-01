import { Thunk, Result } from "@prozilla-os/shared";
import { VirtualFile, VirtualFolder } from "../virtual-drive";
import { Command } from "./command";
import { ShellEnvironment } from "./shellEnvironment";

const modules = import.meta.glob("./commands/*.ts");

/**
 * An executable command or file.
 */
export type Executable = Command | VirtualFile;

/**
 * Represent the result of the resolution of an executable.
 */
export type ExecutableResolutionResult = Result<Executable, string>;

type ExecutableResolutionAsyncResult = Result.Async<Executable, string>;

export class ExecutableResolver {
	private static builtins: Command[] = [];
	private static builtinsThunk = new Thunk(async () => {
		const commands = await Promise.all(Object.values(modules).map(async (loadModule) => {
			const entries = await loadModule() as Record<string, Command>;
			const commandName = Object.keys(entries)[0];
			const command = entries[commandName] as Command | undefined;

			if (command !== undefined && !command.name)
				command.setName(commandName.toLowerCase());

			return command ?? null;
		}));

		this.builtins = commands.filter((command) => command != null);
		return this.builtins;
	});

	static readonly NOT_FOUND_ERROR = "Command not found";
	static readonly IS_DIRECTORY_ERROR = "Is a directory";

	/**
	 * Finds the executable with the given name.
	 * @param name - The name of the executable.
	 * @param env - The environment to read the path variable from.
	 * @param workingDirectory - The directory to search in.
	 */
	public static async resolve(name: string, env: ShellEnvironment, workingDirectory: VirtualFolder): Promise<ExecutableResolutionResult> {
		if (name.includes("/"))
			return await this.resolvePath(name, workingDirectory);

		return await Result.nonNullOrElseAsync(
			await this.getBuiltin(name),
			() => this.resolveFromPathVariable(name, env, workingDirectory)
		);
	}

	/**
	 * Resolves a specific path to a {@link VirtualFile}.
	 * @param path - The path to navigate to.
	 * @param workingDirectory - The directory to start the navigation from.
	 * @returns The resolved file or a failure if this is a directory or does not exist.
	 */
	private static async resolvePath(path: string, workingDirectory: VirtualFolder): Promise<ExecutableResolutionResult> {
		const target = await workingDirectory.navigate(path);
		return Result.nonNullOr(target, this.NOT_FOUND_ERROR)
			.filter((target) => target.isFile(), () => this.IS_DIRECTORY_ERROR);
	}

	/**
	 * Attempts to resolve an executable by searching through the directories defined in the PATH variable.
	 * @param name - The name of the executable.
	 * @param env - The environment containing the PATH variable.
	 * @param workingDirectory - The directory to use for path resolution.
	 * @returns The first matching executable found in the PATH.
	 */
	private static resolveFromPathVariable(name: string, env: ShellEnvironment, workingDirectory: VirtualFolder): ExecutableResolutionAsyncResult {
		return Result.nonNullOr(env.path, this.NOT_FOUND_ERROR)
			.nextAsync((pathString) => Result.anyAsync(
				pathString.split(":"),
				(directory) => this.resolvePath(`${directory}/${name}`, workingDirectory),
				Result.error(this.NOT_FOUND_ERROR)
			));
	}

	/**
	 * Finds the builtin command with the given name.
	 * @param name - The name of the builtin.
	 * @returns The builtin with the given name, or `null` if there is none.
	 */
	public static async getBuiltin(name: string, predicate = (command: Command) => command.matches(name)): Promise<Command | null> {
		const builtins = await this.getBuiltins();
		return builtins.find(predicate) ?? null;
	}

	public static async reload() {
		this.builtinsThunk.invalidate();
		await this.getBuiltins();
	}

	public static async addBuiltin(command: Command) {
		await this.getBuiltins();
		this.builtins.push(command);
	}

	public static async getBuiltins() {
		return await this.builtinsThunk.resolve();
	}
}