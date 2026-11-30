import { AppsConfig, DesktopConfig, EXIT_CODE, HistoryFlags, MiscConfig, ModalsConfig, SettingsManager, Shell, Stream, SystemManager, SystemManagerParams, TaskbarConfig, TrackingConfig, Vector2, VirtualDriveConfig, VirtualFile, VirtualFolder, VirtualRoot, WindowsConfig } from "@prozilla-os/core";
import { ANSI, BASE_URL, clamp } from "@prozilla-os/shared";
import { emitKeypressEvents, Key } from "node:readline";
import { subscribe } from "valtio/vanilla";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import { MountedFolder } from "../virtual-drive";
import { getHostDrives, toMountedPath } from "../virtual-drive/mount.utils";

const CLEAR_ROW = ANSI.input.carriageReturn + ANSI.screen.clearLine;
const CLEAR_SCREEN = ANSI.screen.clear + ANSI.screen.home;

const KEY_MAP: Partial<Record<string, string>> = {
	return: "Enter",
	tab: "Tab",
	backspace: "Backspace",
	delete: "Delete",
	up: "ArrowUp",
	down: "ArrowDown",
	left: "ArrowLeft",
	right: "ArrowRight",
	escape: "Escape",
	home: "Home",
	end: "End",
};

class HeadlessSystemManager extends SystemManager {

	constructor(params: Partial<SystemManagerParams> & { dry?: boolean } = {}) {
		super({
			systemName: params.systemName ?? null,
			tagLine: params.tagLine ?? null,
			appsConfig: params.appsConfig ?? new AppsConfig(),
			desktopConfig: params.desktopConfig ?? new DesktopConfig(),
			miscConfig: params.miscConfig ?? new MiscConfig(),
			modalsConfig: params.modalsConfig ?? new ModalsConfig(),
			taskbarConfig: params.taskbarConfig ?? new TaskbarConfig(),
			trackingConfig: params.trackingConfig ?? new TrackingConfig(),
			windowsConfig: params.windowsConfig ?? new WindowsConfig(),
			virtualDriveConfig: params.virtualDriveConfig ?? new VirtualDriveConfig({
				defaultData: {
					includeAppsFolder: true,
					includeDesktopFolder: true,
					includeDocumentsFolder: true,
					includePicturesFolder: true,
					includeSourceTree: false,
					loadData: async (root) => {
						await root.createFolder("mnt", async (mountFolder) => {
							for (const { name, path } of await getHostDrives()) {
								const folder = new MountedFolder(name, path);
								await mountFolder.addFolder(folder);
								folder.readOnly = params.dry ?? false;
							}
						});
					},
				},
				saveData: false,
			}),
		});
	}

}

class HeadlessVirtualRoot extends VirtualRoot {

	constructor(systemManager: SystemManager) {
		super(systemManager);
	}

	override readSource(source: string): Promise<string | null> {
		if (source.startsWith("/")) {
			source = BASE_URL + source.slice(1);
		}
		return super.readSource(source);
	}

}

function getTerminalSize() {
	return new Vector2(process.stdout.columns || 0, process.stdout.rows || 0);
}

/**
 * Moves the terminal cursor horizontally.
 * @param columns - The number of columns to move to the right.
 */
function moveTerminalCursor(columns: number) {
	if (columns < 0) {
		process.stdout.write(ANSI.cursor.back(-columns));
	} else if (columns > 0) {
		process.stdout.write(ANSI.cursor.forward(columns));
	}
}

/**
 * A headless Posh shell.
 * @example
 * const shell = new HeadlessShell();
 * const input = process.argv.slice(2).map(Shell.quote).join(" ");
 *
 * const exitCode = await shell.start(input);
 * process.exit(exitCode);
 */
export class HeadlessShell extends Shell {
	#isInteractive = false;
	#isCursorVisible = true;
	#cursorIndex = 0;
	#onExit = () => {};

	constructor(systemManager: SystemManager, virtualRoot: VirtualRoot, settingsManager: SettingsManager, workingDirectory: VirtualFolder, homeDirectory: VirtualFolder | null = null) {
		Object.assign(globalThis, { DOMParser, XMLSerializer });
		
		super({
			virtualRoot,
			systemManager,
			settingsManager,
			exit: () => {
				if (this.state.isUsingAltScreen)
					process.stdout.write(ANSI.screen.exitAltBuffer);
				this.setTTYRawMode(false);
				this.#onExit();
			},
			sizeRef: {
				current: getTerminalSize(),
			},
		}, workingDirectory, homeDirectory);

		process.on("exit", () => {
			if (!this.isCursorVisible)
				process.stdout.write(ANSI.cursor.show);
		});
		
		process.stdout.on("resize", () => {
			const size = getTerminalSize();
			this.config.sizeRef.current.set(size.x, size.y);
		});
	}

	/**
	 * Executes the given command string or starts interactive mode if the command string is empty.
	 * @param input - The input string.
	 * @returns The exit code.
	 */
	public async start(input?: string | VirtualFile): Promise<number> {
		return input !== undefined && (typeof input !== "string" || input.length !== 0)
			? await this.startCommand(input)
			: await this.startInteractiveMode();
	}

	/**
	 * Executes the given command string.
	 * @param input - The input string.
	 * @returns The exit code.
	 */
	public async startCommand(input: string | VirtualFile): Promise<number> {
		this.#onExit = () => {};
		this.#isInteractive = false;

		const stdin = new Stream();
		const stdout = new Stream();
		const stderr = new Stream();

		stdout.on(Stream.DATA_EVENT, (data: string) => {
			if (data.includes(ANSI.screen.enterAltBuffer))
				this.setCursorVisible(false);

			process.stdout.write(data);

			if (data.includes(ANSI.screen.exitAltBuffer))
				this.setCursorVisible(true);
		});
	
		stderr.on(Stream.DATA_EVENT, (data: string) => {
			process.stderr.write(data);
		});

		const isTTY = process.stdin.isTTY;
		this.setTTYRawMode(true);

		const handleInput = (chunk: Buffer) => {
			const text = chunk.toString();

			if (isTTY && (text === ANSI.input.ctrlC || text === ANSI.input.ctrlD)) {
				stdin.end();
			} else {
				void stdin.write(text);
			}
		};

		const handleEnd = () => stdin.end();

		process.stdin.on("data", handleInput);
		process.stdin.on("end", handleEnd);

		const exitCode = await this.interpreter.execute(input, {
			stdin,
			stdout,
			stderr,
		});

		this.setTTYRawMode(false);
		process.stdin.pause();

		return new Promise((resolve) => {
			// Clean up and exit
			process.stdout.write("", () => {
				process.stdin.off("data", handleInput);
				process.stdin.off("end", handleEnd);
				resolve(exitCode);
			});
		});
	}

	/**
	 * Starts interactive mode.
	 * @returns The exit code.
	 */
	public async startInteractiveMode(): Promise<number> {
		this.#onExit = () => {};

		if (!process.stdin.isTTY) {
			process.stderr.write("Interactive mode requires an interactive terminal.\n");
			return EXIT_CODE.generalError;
		}

		this.#isInteractive = true;
		this.#cursorIndex = this.state.line.length;

		emitKeypressEvents(process.stdin);
		process.stdin.setRawMode(true);

		let writtenEntries = 0;
		let wasUsingAltScreen = false;

		const render = () => {
			const { history, isUsingAltScreen, isRawMode, cursorPosition, stream, ttyBuffer, prompt, line, isExited } = this.state;

			const showCursor = isRawMode || !isUsingAltScreen && stream == null;

			if (!showCursor)
				this.setCursorVisible(false);

			if (isUsingAltScreen !== wasUsingAltScreen) {
				process.stdout.write(isUsingAltScreen ? ANSI.screen.enterAltBuffer : ANSI.screen.exitAltBuffer);
				wasUsingAltScreen = isUsingAltScreen;
			}

			if (isUsingAltScreen) {
				process.stdout.write(CLEAR_SCREEN + (ttyBuffer ?? ""));

				if (isRawMode)
					process.stdout.write(ANSI.cursor.position(cursorPosition.y + 1, cursorPosition.x + 1));
			} else {
				const newEntries = history.slice(writtenEntries);
				writtenEntries += newEntries.length;

				process.stdout.write(CLEAR_ROW);

				for (const entry of newEntries) {
					if (entry.flags & HistoryFlags.Clear) {
						process.stdout.write(CLEAR_SCREEN);
					} else if (entry.displayText != null) {
						process.stdout.write(entry.displayText + "\n");
					}
				}

				const inputLine = stream != null || isExited ? "" : prompt + line;
				process.stdout.write((ttyBuffer ?? "") + inputLine);

				const trailingCharacters = line.length - this.#cursorIndex;
				if (stream == null && trailingCharacters > 0)
					moveTerminalCursor(-trailingCharacters);
			}

			if (showCursor)
				this.setCursorVisible(true);
		};

		const handleKeypress = (input: string | undefined, keypress: Key) => {
			this.handleKeypress(input, keypress);
		};
		process.stdin.on("keypress", handleKeypress);

		const unsubscribe = subscribe(this.state, render);
		render();

		return new Promise((resolve) => {
			this.#onExit = () => {
				if (!this.state.isUsingAltScreen)
					render();
				unsubscribe();
				process.stdin.off("keypress", handleKeypress);
				process.stdin.pause();
				resolve(this.env.exitStatus ?? EXIT_CODE.success);
			};
		});
	}

	private handleKeypress(input: string | undefined, keypress: Key) {
		const { name, ctrl = false, meta = false, shift = false } = keypress;
		const isControlPressed = ctrl || meta;
	
		const key = isControlPressed
			? name ?? ""
			: KEY_MAP[name ?? ""] ?? input ?? "";
	
		if (!key.length)
			return;
	
		if (this.state.stream == null && !isControlPressed) {
			const { line } = this.state;
			const index = this.#cursorIndex;

			switch (key) {
				case "ArrowLeft":
					this.setCursorIndex(index - 1);
					return;
				case "ArrowRight":
					this.setCursorIndex(index + 1);
					return;
				case "Home":
					this.setCursorIndex(0);
					return;
				case "End":
					this.setCursorIndex(line.length);
					return;
				case "Backspace":
					if (index > 0)
						this.setLine(line.slice(0, index - 1) + line.slice(index), index - 1);
					return;
				case "Delete":
					if (index < line.length)
						this.setLine(line.slice(0, index) + line.slice(index + 1), index);
					return;
			}

			if (input?.length === 1 && key === input) {
				this.setLine(line.slice(0, index) + input + line.slice(index), index + 1);
				return;
			}
		}

		void this.handleKeyDown({
			key,
			ctrlKey: ctrl,
			metaKey: meta,
			shiftKey: shift,
			preventDefault: () => {},
		});
	}

	public override setLine(value: string | ((prev: string) => string), cursorIndex?: number) {
		super.setLine(value);
		this.setCursorIndex(cursorIndex ?? this.state.line.length);
	}

	public override get isInteractive() {
		return this.#isInteractive;
	}

	/**
	 * Checks if the cursor is currently visible.
	 * @returns `true` if the cursor is currently visible.
	 */
	public get isCursorVisible() {
		return this.#isCursorVisible;
	}

	/**
	 * Sets the visible state of the cursor.
	 * @param visible - The state to set.
	 */
	public setCursorVisible(visible: boolean) {
		if (!process.stdout.isTTY || visible === this.isCursorVisible)
			return;

		process.stdout.write(visible ? ANSI.cursor.show : ANSI.cursor.hide);
		this.#isCursorVisible = visible;
	}

	private setTTYRawMode(rawMode: boolean) {
		if (process.stdin.isTTY)
			process.stdin.setRawMode(rawMode);
	}

	private setCursorIndex(index: number) {
		const target = clamp(index, 0, this.state.line.length);

		if (this.#isInteractive)
			moveTerminalCursor(target - this.#cursorIndex);

		this.#cursorIndex = target;
	}

	public static async create(dry?: boolean, path?: string) {
		const systemManager = new HeadlessSystemManager({ dry });
		const virtualRoot = new HeadlessVirtualRoot(systemManager);
		const settingsManager = new SettingsManager(virtualRoot, false);

		await virtualRoot.init();
		const homeDirectory = await virtualRoot.navigateToHome();
		const workingDirectory = path !== undefined
			? await virtualRoot.navigateToFolder(await toMountedPath(path)) ?? homeDirectory
			: homeDirectory;

		return new HeadlessShell(systemManager, virtualRoot, settingsManager, workingDirectory, homeDirectory);
	}
}