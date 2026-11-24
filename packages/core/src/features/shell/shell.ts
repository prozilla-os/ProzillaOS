import { proxy, ref } from "valtio";
import { Stream, StreamSignal } from "./streams/stream";
import { ExecutableResolver } from "./executableResolver";
import { ANSI, Ansi, clamp, getLongestCommonPrefix, removeDuplicatesFromArray, Vector2 } from "@prozilla-os/shared";
import { EXIT_CODE, HOSTNAME, USERNAME } from "../../constants/shell.const";
import { App } from "../apps/app";
import { VirtualFolder, VirtualRoot } from "../virtual-drive";
import { SettingsManager } from "../settings/settingsManager";
import { SystemManager } from "../system/systemManager";
import { ShellEnvironment } from "./shellEnvironment";
import { ShellInterpreter } from "./shellInterpreter";
import { CommandOutput, CommandContext } from "./command";
import { KeyboardEvent } from "react";

export enum HistoryFlags {
	None = 0,
	Command = 1 << 0,
	Clear = 1 << 1,
}

/**
 * Represents a single entry in the shell's output history.
 */
export interface HistoryEntry {
	/** The text content to display in the terminal. */
	displayText?: string;
	/** The raw input string of the command in this entry. */
	input?: string;
	flags: HistoryFlags;
}

/**
 * Configuration options for initializing a new Shell instance.
 */
export interface ShellConfig {
	/** The application instance that owns and manages this shell. */
	app?: App;
	/** The initial working directory path (e.g., "~" or "/bin"). */
	path?: string;
	/** A string to pre-fill the shell input with. */
	input?: string;
	virtualRoot: VirtualRoot;
	systemManager: SystemManager;
	settingsManager: SettingsManager;
	/** Callback function to trigger when the shell process should be terminated. */
	exit: () => void;
	/** A reactive reference containing the current terminal dimensions in rows and columns. */
	sizeRef: { current: Vector2 };
	/** Optional initial environment variables to populate the shell with. */
	env?: Record<string, string>;
}

/**
 * The internal reactive state of the shell.
 */
export interface ShellState {
	/** An array of all past outputs and commands displayed in the terminal. */
	history: HistoryEntry[];
	/** The current, unsubmitted text in the input line. */
	line: string;
	/** Current position in the history search (0 is the current line). */
	historyOffset: number;
	/** The current directory the shell is operating within. */
	workingDirectory: VirtualFolder;
	/** The formatted prompt string (e.g., "user@host:~$ "). */
	prompt: string;
	/** The current active input stream for a running process. */
	stream: Stream | null;
	/** Temporary storage for data written to the terminal while a stream is active. */
	ttyBuffer: string | null;
	/** Indicates if a process has requested the Alternate Screen Buffer (e.g., a text editor). */
	isUsingAltScreen: boolean;
	/** A reactive view of the current environment variables. */
	env: Record<string, string>;
	/** Indicates whether the shell is currently in raw mode, forwarding all keystrokes directly to the active stream. */
	isRawMode: boolean;
	/** The position of the cursor in raw mode. */
	cursorPosition: Vector2;
	/** {@code true} if the shell has been killed. */
	isExited: boolean;
}

/**
 * Standard input, output, and error streams for a process.
 */
export interface ProcessIO {
	/** The stream used to receive input data. */
	stdin: Stream;
	/** The stream used to output standard data. */
	stdout: Stream;
	/** The stream used to output error messages. */
	stderr: Stream;
	/** The environment the process may read from or write to. */
	env: ShellEnvironment;
}

/**
 * Represents an active or pending process within the shell.
 */
export interface Process extends ProcessIO {
	/** The executable name or alias being invoked. */
	commandName: string;
	/** Array of string arguments passed to the command. */
	args: string[];
	/** {@code true} if this process is in any position inside of a pipeline except the first. */
	isPiped: boolean;
	/** {@code true} if this process runs in its own subshell. */
	isIsolated: boolean;
}

/**
 * The context object provided to command execution functions.
 */
export interface ShellContext extends ProcessIO {
	/** Reference to the parent Shell instance. */
	shell: Shell;
	/** The directory where the command was executed. */
	workingDirectory: VirtualFolder;
	/** The name of the user executing the command. */
	username: string;
	/** The hostname of the virtual system. */
	hostname: string;
	/** The full, unparsed command line string (excluding pipes/redirects). */
	rawLine: string;
	/** Array of parsed flags in their short form (e.g., ["l", "a"]). */
	options: string[];
	/** Map of option keys in their short form to their provided values. */
	inputs: Record<string, string>;
	/** Millisecond timestamp of when the command was started. */
	timestamp: number;
	virtualRoot: VirtualRoot;
	settingsManager: SettingsManager;
	systemManager: SystemManager;
	/** The owning application, if any. */
	app?: App;
	/** The current dimensions of the terminal window. */
	readonly size: Vector2;
	/** The scoped environment variables for this process. */
	env: ShellEnvironment;
	/** The scoped environment variables for the parent of this process. */
	parentEnv: ShellEnvironment;
	toCommandContext: (args: string[]) => CommandContext;
}

/**
 * A Bash-like shell emulator, called Posh (ProzillaOS shell), that handles command parsing, environment management, 
 * autocompletion, and process I/O.
 */
export class Shell {
	/** The reactive state of this shell. */
	state: ShellState;
	/** The configuration used to initialize this shell. */
	config: ShellConfig;
	/** The environment variable manager for this shell. */
	env: ShellEnvironment;
	/** The logic handler for parsing and executing command strings. */
	interpreter: ShellInterpreter;
	#initializationTask: Promise<void> | null = null;
	#hasStartedInitializing = false;

	static readonly NAME = "posh";

	static readonly MISSING_ARGS_ERROR = "requires at least 1 argument";
	static readonly MISSING_OPTIONS_ERROR = "requires at least 1 option";
	static readonly COMMAND_FAILED_ERROR = "Command failed";
	static readonly USAGE_ERROR = "Incorrect usage";
	static readonly INVALID_PATH_ERROR = "No such file or directory";

	static readonly SUDO_COMMAND = "sudo";
	/** Regex used to strip specific ANSI escape codes from the TTY buffer. */
	private static readonly STRIP_ANSI_REGEX = new RegExp(
		[ANSI.screen.enterAltBuffer, ANSI.screen.exitAltBuffer, ANSI.screen.clear, ANSI.screen.home]
			.map((code) => code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
			.join("|"),
		"g"
	);
	// eslint-disable-next-line no-control-regex
	private static readonly CURSOR_REGEX = /\x1b\[(\d+);(\d+)H/g;

	private static readonly KEY_TO_ANSI: Record<string, string> = {
		"Enter": ANSI.input.lineFeed,
		"Tab": ANSI.input.horizontalTab,
		"Backspace": ANSI.input.backspace,
		"Delete": ANSI.input.delete,
		"ArrowUp": ANSI.input.arrowUp,
		"ArrowDown": ANSI.input.arrowDown,
		"ArrowRight": ANSI.input.arrowRight,
		"ArrowLeft": ANSI.input.arrowLeft,
		"Escape": ANSI.input.escape,
		"Control+a": ANSI.input.ctrlA,
		"Control+b": ANSI.input.ctrlB,
		"Control+c": ANSI.input.ctrlC,
		"Control+d": ANSI.input.ctrlD,
		"Control+e": ANSI.input.ctrlE,
		"Control+f": ANSI.input.ctrlF,
		"Control+g": ANSI.input.ctrlG,
		"Control+h": ANSI.input.ctrlH,
		"Control+i": ANSI.input.ctrlI,
		"Control+j": ANSI.input.ctrlJ,
		"Control+k": ANSI.input.ctrlK,
		"Control+l": ANSI.input.ctrlL,
		"Control+m": ANSI.input.ctrlM,
		"Control+n": ANSI.input.ctrlN,
		"Control+o": ANSI.input.ctrlO,
		"Control+p": ANSI.input.ctrlP,
		"Control+q": ANSI.input.ctrlQ,
		"Control+r": ANSI.input.ctrlR,
		"Control+s": ANSI.input.ctrlS,
		"Control+t": ANSI.input.ctrlT,
		"Control+u": ANSI.input.ctrlU,
		"Control+v": ANSI.input.ctrlV,
		"Control+w": ANSI.input.ctrlW,
		"Control+x": ANSI.input.ctrlX,
		"Control+y": ANSI.input.ctrlY,
		"Control+z": ANSI.input.ctrlZ,
	};

	static readonly POSHRC_PATH = "~/.poshrc";

	constructor(config: ShellConfig) {
		this.config = config;
		const workingDirectory = config.virtualRoot.navigateToFolder(config.path ?? "~") ?? config.virtualRoot;
			
		this.env = new ShellEnvironment({
			[ShellEnvironment.USER]: USERNAME,
			[ShellEnvironment.HOSTNAME]: HOSTNAME,
			[ShellEnvironment.PROMPT]: `${Ansi.cyan("\\u@\\h")}:${Ansi.blue("\\w")}$ `,
			[ShellEnvironment.HOME]: config.virtualRoot.navigateToFolder("~")?.absolutePath ?? "~",
			[ShellEnvironment.WORKING_DIRECTORY]: workingDirectory.root ? "/" : workingDirectory.path,
			[ShellEnvironment.PREVIOUS_WORKING_DIRECTORY]: workingDirectory.root ? "/" : workingDirectory.path,
			[ShellEnvironment.SHELL]: Shell.NAME,
			...config.app ? { [ShellEnvironment.TERMINAL]: config.app.name } : {},
			...config.env,
		}, workingDirectory);

		this.state = proxy<ShellState>({
			history: [],
			line: config.input ?? "",
			historyOffset: 0,
			workingDirectory: ref(workingDirectory),
			prompt: "",
			stream: null,
			ttyBuffer: null,
			isUsingAltScreen: false,
			env: this.env.store,
			isRawMode: false,
			cursorPosition: Vector2.ZERO,
			isExited: false,
		});

		this.interpreter = new ShellInterpreter(this);
		void this.init();
	}

	/**
	 * Initializes this shell.
	 */
	public async init() {
		if (this.#hasStartedInitializing)
			return;

		this.#hasStartedInitializing = true;

		if (this.#initializationTask)
			return await this.#initializationTask;

		this.#initializationTask = (async () => {
			await this.loadPoshrc();
			if (this.env.isExiting) {
				this.kill();
				return;
			}
			await this.updatePrompt();

			this.#initializationTask = null;
		})();
	}

	public async loadPoshrc() {
		const poshrc = this.config.virtualRoot.navigateToFile(Shell.POSHRC_PATH);
		if (poshrc != null)
			await this.interpreter.execute(poshrc);
	}

	public async handleKeyDown(event: Pick<KeyboardEvent, "key" | "preventDefault"> & Partial<Pick<KeyboardEvent, "ctrlKey" | "metaKey" | "shiftKey">>) {
		const { key, ctrlKey = false, metaKey = false, shiftKey = false } = event;
		const isControlPressed = ctrlKey || metaKey;


		if (isControlPressed && !shiftKey) {
			if (key === "c") {
				event.preventDefault();
				this.interrupt();
				return;
			} else if (key === "d" && !this.state.isRawMode) {
				if (this.state.stream) {
					event.preventDefault();
					this.state.stream.end();
					return;
				} else if (!this.state.line.length) {
					event.preventDefault();
					this.pushHistory({
						displayText: this.state.prompt + "exit",
						flags: HistoryFlags.None,
					});
					this.kill();
					return;
				}
			}
		}

		if (this.state.stream) {
			if (this.state.isRawMode) {
				event.preventDefault();
				const lookupKey = isControlPressed ? `Control+${key.toLowerCase()}` : key;
				const data = Shell.KEY_TO_ANSI[lookupKey] ?? (key.length === 1 ? key : "");
				if (data)
					await this.state.stream.write(data);
			}
			
			return;
		}

		if (key === "Tab") {
			event.preventDefault();
			this.autoComplete();
		} else if (key === "Enter") {
			await this.run(this.state.line);
		} else if (key === "ArrowUp") {
			event.preventDefault();
			this.historySearch(1);
		} else if (key === "ArrowDown") {
			event.preventDefault();
			this.historySearch(-1);
		}
	}

	/**
	 * Toggles raw mode, which forwards all keystrokes directly to the active stream.
	 * @param rawMode - Whether to enable raw mode.
	 */
	public setRawMode(rawMode: boolean) {
		this.state.isRawMode = rawMode;
	}

	/**
	 * Sends a signal to the shell or the currently active foreground process.
	 * @param signal - The signal to send. Defaults to `"SIGTERM"`.
	 */
	public terminate(signal: StreamSignal = "SIGTERM") {
		if (signal === "SIGKILL") {
			this.state.isExited = true;
			this.config.exit();
			return;
		}

		const isInterrupt = signal === "SIGINT";
		const hasActiveStream = this.state.stream != null;

		if (hasActiveStream) {
			const output = (this.state.ttyBuffer ?? "") + (isInterrupt ? "^C" : "");
			
			if (output && !this.state.isUsingAltScreen)
				this.pushHistory({ displayText: output, flags: HistoryFlags.None });
			
			this.state.stream?.signal(signal);
			this.state.stream?.end();
			this.state.stream = null;
			this.state.ttyBuffer = null;
			this.state.isUsingAltScreen = false;
			this.state.isRawMode = false;
		}

		this.interpreter.terminatePipeline(signal);

		if (isInterrupt && !hasActiveStream) {
			this.pushHistory({
				displayText: this.state.prompt + this.state.line + "^C",
				flags: HistoryFlags.Command,
				input: this.state.line,
			});
			this.clearLine();
		}
	}

	/**
	 * Convenience method to send the `SIGINT` (Interrupt) signal.
	 * @see {@link Shell.terminate}
	 */
	public interrupt() {
		this.terminate("SIGINT");
	}

	/**
	 * Convenience method to send the `SIGKILL` (Kill) signal, closing the shell.
	 * @see {@link Shell.terminate}
	 */
	public kill() {
		this.terminate("SIGKILL");
	}

	/**
	 * Refreshes the prompt string based on the current user, hostname, and working directory.
	 */
	public async updatePrompt() {
		const prompt = this.env.prompt ?? "\\u@\\h:\\w$ ";
		this.state.prompt = await this.interpreter.evaluatePrompt(prompt, this.env);
	}

	/**
	 * Updates the text in the current input line.
	 * @param value - The new string value or a function that receives the previous value.
	 */
	public setLine(value: string | ((prev: string) => string)) {
		this.state.line = typeof value === "function" ? value(this.state.line) : value;
	}

	/**
	 * Appends a new entry to the terminal history.
	 * @param entry - The history entry to add.
	 */
	public pushHistory(entry: HistoryEntry) {
		this.state.history.push(entry);
	}

	/**
	 * Writes raw text to the shell, handling ANSI escape codes for screen clearing and alt buffers.
	 * @param text - The string data to write to the TTY.
	 */
	public write(text: string) {
		if (text.includes(ANSI.screen.enterAltBuffer)) {
			this.state.isUsingAltScreen = true;
			this.state.ttyBuffer = null;
		}

		if (text.includes(ANSI.screen.clear) || text.includes(ANSI.screen.home)) {
			if (!this.state.isUsingAltScreen) {
				this.pushHistory({ flags: HistoryFlags.Clear });
			}
			this.state.ttyBuffer = null;
		}

		if (text.includes(ANSI.screen.exitAltBuffer)) {
			this.state.isUsingAltScreen = false;
			this.state.ttyBuffer = null;
		}

		let match;
		while ((match = Shell.CURSOR_REGEX.exec(text)) !== null) {
			const row = parseInt(match[1]) - 1;
			const column = parseInt(match[2]) - 1;
			this.state.cursorPosition = new Vector2(column, row);
		}

		const remainingText = text.replace(Shell.STRIP_ANSI_REGEX, "")
			.replace(Shell.CURSOR_REGEX, "");
		if (!remainingText.length)
			return;

		this.state.ttyBuffer = (this.state.ttyBuffer ?? "") + remainingText;

		if (!this.state.isUsingAltScreen && this.state.ttyBuffer.includes("\n")) {
			const lines = this.state.ttyBuffer.split("\n");
			const lastLine = lines.pop() ?? "";

			for (const line of lines) {
				this.pushHistory({ displayText: line, flags: HistoryFlags.None });
			}

			this.state.ttyBuffer = lastLine;
		}
	}

	/**
	 * Runs a command and returns its output and exit code.
	 * @param input - The command string to execute.
	 * @returns The output and exit code of the command.
	 */
	public async generate(input: string, io?: Partial<ProcessIO>) {
		const stream = io?.stdout ?? new Stream();
		let output = "";

		const onData = (data: string) => {
			output += data;
		};
		stream.on(Stream.DATA_EVENT, onData);

		try {
			const exitCode = await this.interpreter.execute(input, {
				stdout: stream,
				stderr: stream,
			});

			return { output, exitCode };
		} finally {
			stream.off(Stream.DATA_EVENT, onData);
			if (stream !== io?.stdout)
				stream.end();
		}
	}

	/**
	 * Commits the current input line and executes the given command string.
	 * @param input - The command string to execute.
	 * @returns A promise that resolves with the final exit code of the execution.
	 */
	public async run(input: string) {
		this.commitLine(input);
		
		const exitCode = await this.interpreter.execute(input);
		if (this.env.isExiting) {
			this.kill();
			return exitCode;
		}

		await this.updatePrompt();
		return exitCode;
	}

	/**
	 * Commits the current line or the given input string.
	 * @param input - The input string.
	 */
	public commitLine(input = this.state.line) {
		const prefix = this.state.ttyBuffer ?? "";
		this.state.ttyBuffer = null;
		this.clearLine();
		
		this.pushHistory({ 
			displayText: prefix + this.state.prompt + input, 
			flags: HistoryFlags.Command, 
			input, 
		});
	}

	/**
	 * Clears the current input line and resets the history search offset.
	 */
	public clearLine() {
		this.setLine("");
		this.state.historyOffset = 0;
	}

	/**
	 * Navigates through command history.
	 * @param direction - Positive to go back in time, negative to go forward.
	 */
	public historySearch(direction: number) {
		const inputHistory = this.state.history.filter(({ flags }) => (flags & HistoryFlags.Command) !== 0);
		const index = clamp(this.state.historyOffset + direction, 0, inputHistory.length);

		if (index === this.state.historyOffset) {
			if (direction < 0)
				this.setLine("");
			return;
		}

		this.setLine(index === 0 ? "" : inputHistory[inputHistory.length - index].input ?? "");
		this.state.historyOffset = index;
	}

	/**
	 * Changes the current working directory and updates `PWD`/`OLDPWD` environment variables.
	 * @param directory - The virtual folder to switch to.
	 */
	public setWorkingDirectory(directory: VirtualFolder, env = this.env) {
		env.workingDirectory = directory;
		if (env === this.env)
			this.state.workingDirectory = directory;
	}

	/**
	 * Calculates possible completions for the current input based on commands and file paths.
	 * @returns An array of string suggestions.
	 */
	public getCompletions() {
		const words = this.state.line.split(" ");
		const lastWord = words.at(-1) ?? "";
		const isFirstWord = words.length <= 1;

		let completions: string[] = [];
		if (isFirstWord && !lastWord.includes("/")) {
			const names = [
				...ExecutableResolver.builtins.map((command) => command.name),
				...this.env.aliases.keys(),
			];
			completions = removeDuplicatesFromArray(names).filter((name) => name.startsWith(lastWord));
		}

		if (!isFirstWord || lastWord.includes("/") || lastWord.startsWith(".")) {
			const pathParts = lastWord.split("/");
			const searchTerm = pathParts.pop() ?? "";
			const path = pathParts.join("/") || (lastWord.startsWith("/") ? "/" : ".");

			const directory = this.state.workingDirectory.navigateToFolder(path);
			if (directory) {
				const entries = [...directory.getSubFolders(true), ...directory.getFiles(true)];
				const pathCompletions = entries
					.map((entry) => entry.id + (entry.isFolder() ? "/" : ""))
					.filter((id) => id.startsWith(searchTerm));
				
				completions = [...completions, ...pathCompletions];
			}
		}

		return completions;
	}

	/**
	 * Performs an auto-completion action. If one match is found, it completes the line. 
	 * If multiple are found, it lists them in the history.
	 */
	public autoComplete() {
		const completions = this.getCompletions();
		if (!completions.length)
			return;

		const parts = this.state.line.split(" ");
		const lastWord = parts.pop() ?? "";
		const commonPrefix = getLongestCommonPrefix(completions);

		const pathParts = lastWord.split("/");
		const searchTerm = pathParts.pop() ?? "";

		// If there's a common prefix longer than the current input, complete it
		if (commonPrefix.length > searchTerm.length) {
			pathParts.push(commonPrefix);
			parts.push(pathParts.join("/"));
			this.setLine(parts.join(" "));
			return;
		}

		// Handle single or multiple matches
		if (completions.length === 1) {
			pathParts.push(completions[0]);
			parts.push(pathParts.join("/"));
			this.setLine(parts.join(" "));
		} else {
			this.pushHistory({
				displayText: this.state.prompt + this.state.line,
				flags: HistoryFlags.Command,
				input: this.state.line,
			});
			this.pushHistory({
				displayText: completions.join("  "),
				flags: HistoryFlags.None,
			});
		}
	}

	/**
	 * Sets the shell to raw mode, listens for input on stdin.
	 * @param stdin - The standard input stream.
	 * @param onData - The callback to handle incoming data chunks.
	 */
	public async readRawInput(stdin: Stream, onData: (data: string) => void | Promise<void>) {
		this.setRawMode(true);

		const handleData = (data: string) => {
			void onData(data);
		};

		stdin.on(Stream.DATA_EVENT, handleData);
		await stdin.wait();
		stdin.off(Stream.DATA_EVENT, handleData);
		
		this.setRawMode(false);
	}

	/**
	 * Processes a list of paths, falling back to standard input if the list is empty or contains "-".
	 * @param params
	 * @param params.paths - The list of file paths or "-" for stdin.
	 * @param params.workingDirectory - The directory to resolve paths against.
	 * @param params.commandName - The name of the command invoking this utility.
	 * @param params.onContent - Callback for file content.
	 * @param params.onStdinData - Callback for standard input data.
	 */
	public async readFiles({
		paths,
		workingDirectory,
		stdin,
		stderr,
		commandName,
		onContent,
		onStdinData,
	}: {
		paths: string[],
		workingDirectory: VirtualFolder,
		commandName: string,
		onContent: (content: string) => void | Promise<void>,
		onStdinData: (data: string) => void | Promise<void>
	} & Pick<ProcessIO, "stdin" | "stderr">) {
		let exitCode: number = EXIT_CODE.success;

		if (!paths.length) {
			await this.readRawInput(stdin, onStdinData);
			return exitCode;
		}

		for (const path of paths) {
			if (path === "-") {
				await this.readRawInput(stdin, onStdinData);
				continue;
			}

			const target = workingDirectory.navigate(path);

			if (!target) {
				exitCode = await Shell.writeError(stderr, commandName, `${path}: ${Shell.INVALID_PATH_ERROR}`);
				continue;
			}

			if (target.isFolder()) {
				exitCode = await Shell.writeError(stderr, commandName, `${path}: Is a directory`);
				continue;
			}

			const content = await target.read();
			if (content != null)
				await onContent(content);
		}

		return exitCode;
	}

	/**
	 * {@code true} if this shell is running in interactive mode.
	 */
	public get isInteractive() {
		return true;
	}

	/**
	 * Utility to write a formatted error message to a stream and return an exit code.
	 * @param stream - The stream to receive the error output.
	 * @param commandName - The name of the command reporting the error.
	 * @param error - A single string or array of strings representing the error message.
	 * @param exitCode - The numerical exit code to return.
	 * @returns `exitCode`.
	 */
	public static async writeError(stream: Stream, commandName: string, error: string | string[] = Shell.COMMAND_FAILED_ERROR, exitCode: number = EXIT_CODE.generalError) {
		await Shell.printLn(stream, Ansi.red(`${commandName}: ${typeof error === "string" ? error : error.join(": ")}`));
		return exitCode;
	}

	/**
	 * Executes a task repeatedly and writes its output to `stdout`.
	 * @returns A promise that resolves when the loop is finished.
	 */
	public static async loop({ stdout, stdin, task, delay = 0, maxIterations }: Pick<ProcessIO, "stdout" | "stdin"> & {
		task: () => string,
		delay?: number,
		maxIterations?: number,
	}) {
		return await Shell.animate({
			stdout,
			stdin,
			render: (iterations) => {
				if (maxIterations !== undefined && iterations >= maxIterations)
					stdin.end();
				return task();
			},
			delay,
			clear: false,
			stopOnBlank: false,
			useAltBuffer: false,
		});
	}

	/**
	 * Executes a frame-based animation in the terminal using the Alternate Screen Buffer.
	 * @returns A promise that resolves when the animation is stopped.
	 */
	public static async animate({ stdout, stdin, render, delay, clear = true, stopOnBlank = true, useAltBuffer = true }: Pick<ProcessIO, "stdout" | "stdin"> & {
		/** The function that renders each frame. */
		render: (frame: number) => string,
		/** The delay between each frame, in ms. */
		delay: number,
		/** Whether to clear the terminal before each frame. */
		clear?: boolean,
		/** Whether to stop the animation when the rendered frame is blank. */
		stopOnBlank?: boolean,
		/** Whether to use the alt buffer while rendering this animation. */
		useAltBuffer?: boolean,
	}) {
		let frame = 0;

		if (useAltBuffer)
			await stdout.write(ANSI.screen.enterAltBuffer);

		async function stopAnimation(interval: ReturnType<typeof setInterval>) {
			clearInterval(interval);
			if (useAltBuffer)
				await stdout.write(ANSI.screen.exitAltBuffer);
			stdin.end();
		}

		const interval = setInterval(() => {
			const rendered = render(frame);
			let content = rendered;

			if (clear)
				content = ANSI.screen.clear + ANSI.screen.home + content;

			void stdout.write(content).then(() => {
				frame++;

				if (stopOnBlank && !rendered.trim().length && frame > 1)
					void stopAnimation(interval);
			});
		}, delay);

		stdin.on(Stream.END_EVENT, () => {
			void stopAnimation(interval);
		});

		return await stdin.wait(EXIT_CODE.success);
	}

	/**
	 * Reads input data. If `rawLine` is provided, it processes it immediately via the callback.
	 * Otherwise, it waits for data from the `stdin` stream.
	 * @param rawLine - The pre-provided input string.
	 * @param stdin - The input stream to fall back on.
	 * @param callback - Function to process the collected input data.
	 */
	public static async readInput(rawLine: string, stdin: Stream, callback: (data: string) => Promise<CommandOutput> | CommandOutput) {
		if (rawLine.length)
			return await callback(rawLine);

		let buffer = "";
		stdin.on(Stream.DATA_EVENT, (data) => {
			buffer += data;
		});

		return await stdin.wait().then(async () => {
			return buffer.length ? await callback(buffer) : EXIT_CODE.success;
		});
	}

	/**
	 * Utility function that writes `text` followed by a newline (`"\n"`) to `stream`.
	 * @param stream - The stream to write to.
	 * @param text - The text to write.
	 */
	public static async printLn(stream: Stream, text = "") {
		await stream.write(text + "\n");
	}

	public static quote(text: string) {
		return /^[\w@%+=:,./-]+$/.test(text) ? text : `'${text.replace(/'/g, "'\\''")}'`;
	}
}