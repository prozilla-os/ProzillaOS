import { ChangeEventHandler, FC, KeyboardEventHandler, useCallback, useEffect, useRef, useState } from "react";
import styles from "./FileExplorer.module.css";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowUp, faCaretLeft, faCaretRight, faCircleInfo, faCog, faDesktop, faFileLines, faHouse, faImage, faPlus, faSearch, faTrash, faUpload } from "@fortawesome/free-solid-svg-icons";
import { QuickAccessButton } from "./QuickAccessButton";
import { ImportButton } from "./ImportButton";
import { Actions, ClickAction, CODE_EXTENSIONS, DialogBox, DirectoryList, Divider, FileEventHandler, FolderEventHandler, ModalProps, ModalsConfig, OnSelectionChangeParams, useAlert, useAsyncEffect, useContextMenu, useHistory, useSystemManager, useVirtualRoot, useWindowedModal, useWindowsManager, utilStyles, VirtualFile, VirtualFolder, VirtualFolderLink, VirtualRoot, WindowProps } from "@prozilla-os/core";
import { SELECTOR_MODE } from "../constants/fileExplorer.const";
import { FileProperties } from "./modals/file-properties/FileProperties";
import { JSX } from "react/jsx-runtime";
import { Vector2 } from "@prozilla-os/shared";

export interface FileExplorerProps extends WindowProps {
	path?: string;
	selectorMode?: number;
	Footer?: FC;
	onSelectionChange?: (params: OnSelectionChangeParams) => void;
	onSelectionFinish?: (params: OnSelectionChangeParams) => void;
}

export function FileExplorer({ app, path: startPath, selectorMode, Footer, onSelectionChange, onSelectionFinish }: FileExplorerProps) {
	const isSelector = selectorMode != null && selectorMode !== SELECTOR_MODE.NONE;

	const virtualRoot = useVirtualRoot();
	const windowsManager = useWindowsManager();
	const { windowsConfig } = useSystemManager();

	const initialPath = startPath ?? "~";
	const [currentDirectory, setCurrentDirectory] = useState<VirtualFolder | null>(null);
	const [path, setPath] = useState(initialPath);
	const { history, stateIndex, pushState, undo, redo, undoAvailable, redoAvailable } = useHistory<string>(initialPath);
	const [showHidden] = useState(true);
	const { alert } = useAlert();
	const [countResult, setCountResult] = useState<{ directory: VirtualFolder; count: number } | null>(null);
	const navigationId = useRef(0);

	useEffect(() => {
		if (currentDirectory == null)
			return;

		let active = true;
		void currentDirectory.getItemCount(showHidden).then((count) => {
			if (active)
				setCountResult({ directory: currentDirectory, count });
		});

		return () => { active = false; };
	}, [currentDirectory, showHidden]);


	const showDirectory = useCallback((directory: VirtualFolder) => {
		setCurrentDirectory(directory);
		setPath(directory.root ? "/" : directory.path);
	}, []);

	const { openWindowedModal } = useWindowedModal();
	const { onContextMenu: onContextMenuFile } = useContextMenu<VirtualFile>({ Actions: (props) =>
		<Actions {...props}>
			<ClickAction label={!isSelector ? "Open" : "Select"} onTrigger={(_event, file) => {
				if (isSelector) {
					onSelectionChange?.({ files: [(file as VirtualFile).id], directory: currentDirectory! });
					onSelectionFinish?.({ files: [(file as VirtualFile).id], directory: currentDirectory! });
					return;
				}
				if (windowsManager != null)	(file as VirtualFile).open(windowsManager);
			}}/>
			{(props.triggerParams as VirtualFile).isDownloadable() && 
				<ClickAction label="Export" icon={faUpload} onTrigger={(_event, file) => {
					(file as VirtualFile).download();
				}}/>
			}			
			<ClickAction label="Delete" icon={faTrash} onTrigger={(_event, file) => {
				void (file as VirtualFile).delete();
			}}/>
			<ClickAction label="Properties" icon={faCircleInfo} onTrigger={(_event, file) => {
				openWindowedModal({
					title: `${(file as VirtualFile).id} ${windowsConfig.titleSeparator} Properties`,
					iconUrl: (file as VirtualFile).getIconUrl(),
					size: new Vector2(400, 500),
					Modal: (props: object) => <FileProperties file={file as VirtualFile} {...props}/>,
				});
			}}/>
		</Actions>,
	});
	const { onContextMenu: onContextMenuFolder } = useContextMenu({ Actions: (props) =>
		<Actions {...props}>
			<ClickAction label="Open" onTrigger={(_event, folder) => {
				void changeDirectory((folder as VirtualFolderLink).linkedPath ?? (folder as VirtualFolder).name);
			}}/>
			{/* <ClickAction label={`Open in ${APP_NAMES.TERMINAL}`} icon={APP_ICONS.TERMINAL} onTrigger={(event, folder) => {
				windowsManager?.open(APPS.TERMINAL, { startPath: (folder as VirtualFolder).path });
			}}/> */}
			<Divider/>
			<ClickAction label="Delete" icon={faTrash} onTrigger={(_event, folder) => {
				void (folder as VirtualFolder).delete();
			}}/>
		</Actions>,
	});
	// const { onContextMenu: onNew } = useContextMenu({
	// 	modalsManager,
	// 	options: {
	// 		"File": () => { currentDirectory.createFile("New File"); },
	// 		"Folder": () => { currentDirectory.createFolder("New Folder"); }
	// 	}
	// });

	const changeDirectory = useCallback(async (path: string, absolute = false) => {
		const id = ++navigationId.current;
		const origin = absolute || currentDirectory == null ? virtualRoot : currentDirectory;
		const directory = await origin?.navigate(path);

		if (id !== navigationId.current || !directory?.isFolder())
			return;

		showDirectory(directory);
		pushState(directory.path);
	}, [currentDirectory, pushState, showDirectory, virtualRoot]);

	useAsyncEffect(async (signal) => {
		if (history.length === 0)
			return;

		const id = ++navigationId.current;
		const directory = await virtualRoot?.navigate(history[stateIndex]);

		if (!signal.aborted && id === navigationId.current && directory?.isFolder())
			showDirectory(directory);
	}, [history, stateIndex, showDirectory, virtualRoot]);

	useEffect(() => {
		type Error = { message: string };
		const onError = (error: unknown) => {
			alert({
				title: (error as Error).message,
				text: "You have exceeded the virtual drive capacity. Files and folders will not be saved until more storage is freed.",
				iconUrl: app?.iconUrl as string | undefined,
				size: new Vector2(300, 200),
				single: true,
			});
		};

		virtualRoot?.on(VirtualRoot.ERROR_EVENT, onError);

		return () => {
			virtualRoot?.off(VirtualRoot.ERROR_EVENT, onError);
		};
	}, []);

	const onPathChange = (event: Event) => {
		setPath((event.target as HTMLInputElement).value);
	};

	const onKeyDown = async (event: KeyboardEvent) => {
		if (event.key !== "Enter")
			return;

		const value = (event.target as HTMLInputElement).value || "~";
		const id = ++navigationId.current;
		const directory = await virtualRoot?.navigate(value);

		if (id !== navigationId.current)
			return;

		if (directory == null) {
			openWindowedModal({
				title: "Error",
				iconUrl: app?.iconUrl as string | undefined,
				size: new Vector2(300, 150),
				Modal: (props: JSX.IntrinsicAttributes & ModalProps) =>
					<DialogBox {...props}>
						<p>Invalid path: "{value}"</p>
						<button data-type={ModalsConfig.DIALOG_CONTENT_TYPES.closeButton}>Ok</button>
					</DialogBox>,
			});
			return;
		}

		if (directory.isFolder())
			showDirectory(directory);
	};

	useAsyncEffect(async (signal) => {
		if (currentDirectory == null)
			return;

		const count = await currentDirectory.getItemCount(showHidden);

		if (!signal.aborted)
			setCountResult({ directory: currentDirectory, count });
	}, [currentDirectory, showHidden]);

	const itemCount = countResult?.directory === currentDirectory ? countResult.count : undefined;

	if (!currentDirectory)
		return;

	return (
		<div className={!isSelector ? styles.FileExplorer : `${styles.FileExplorer} ${styles.Selector}`}>
			<div className={styles.Header}>
				<button
					title="Back"
					tabIndex={0}
					className={styles.IconButton}
					onClick={() => { undo(); }}
					disabled={!undoAvailable}
				>
					<FontAwesomeIcon icon={faCaretLeft}/>
				</button>
				<button
					title="Forward"
					tabIndex={0}
					className={styles.IconButton}
					onClick={() => { redo(); }}
					disabled={!redoAvailable}
				>
					<FontAwesomeIcon icon={faCaretRight}/>
				</button>
				<button
					title="Up"
					tabIndex={0}
					className={styles.IconButton}
					onClick={() => { void changeDirectory(".."); }}
					disabled={currentDirectory.isRoot != null && currentDirectory.isRoot}
				>
					<FontAwesomeIcon icon={faArrowUp}/>
				</button>
				<button
					title="New"
					tabIndex={0}
					className={styles.IconButton}
					onClick={() => {
						openWindowedModal({
							title: "Error",
							iconUrl: app?.iconUrl as string | undefined,
							size: new Vector2(300, 150),
							Modal: (props: JSX.IntrinsicAttributes & ModalProps) =>
								<DialogBox {...props}>
									<p>This folder is protected.</p>
									<button data-type={ModalsConfig.DIALOG_CONTENT_TYPES.closeButton}>Ok</button>
								</DialogBox>,
						});

						// if (currentDirectory.canBeEdited) {
						// 	onNew(event);
						// } else {
							
						// }
					}}
					disabled={!currentDirectory.canBeEdited}
				>
					<FontAwesomeIcon icon={faPlus}/>
				</button>
				<input
					value={path}
					type="text"
					aria-label="Path"
					className={styles.PathInput}
					tabIndex={0}
					onChange={onPathChange as unknown as ChangeEventHandler}
					onKeyDown={onKeyDown as unknown as KeyboardEventHandler}
					placeholder="Enter a path..."
				/>
				<ImportButton directory={currentDirectory}/>
				<button title="Search" tabIndex={0} className={styles.IconButton}>
					<FontAwesomeIcon icon={faSearch}/>
				</button>
				<button title="Settings" tabIndex={0} className={styles.IconButton}>
					<FontAwesomeIcon icon={faCog}/>
				</button>
			</div>
			<div className={styles.Body}>
				<div className={styles.Sidebar}>
					<QuickAccessButton name={"Home"} onClick={() => { void changeDirectory("~"); }} icon={faHouse}/>
					<QuickAccessButton name={"Desktop"} onClick={() => { void changeDirectory("~/Desktop"); }} icon={faDesktop}/>
					<QuickAccessButton name={"Images"} onClick={() => { void changeDirectory("~/Pictures"); }} icon={faImage}/>
					<QuickAccessButton name={"Documents"} onClick={() => { void changeDirectory("~/Documents"); }} icon={faFileLines}/>
				</div>
				<DirectoryList
					directory={currentDirectory} 
					id="main"
					className={styles.Main}
					showHidden={showHidden}
					onOpenFile={(event, file) => {
						event.preventDefault();
						if (isSelector)
							return void onSelectionFinish?.({ files: [file.id], directory: currentDirectory });
						const options: Record<string, string> = {};
						if (file.extension === "md" || file.extension != null && CODE_EXTENSIONS.includes(file.extension))
							options.mode = "view";
						windowsManager?.openFile(file, options);
					}}
					onOpenFolder={(_event, folder) => {
						void changeDirectory((folder as VirtualFolderLink).linkedPath ?? folder.name);
					}}
					onContextMenuFile={onContextMenuFile as unknown as FileEventHandler}
					onContextMenuFolder={onContextMenuFolder as unknown as FolderEventHandler}
					allowMultiSelect={selectorMode !== SELECTOR_MODE.SINGLE}
					onSelectionChange={onSelectionChange}
				/>
			</div>
			{!isSelector
				? <span className={styles.Footer}>
					<p className={utilStyles.TextLight}>
						{itemCount != null && `${itemCount} ${itemCount === 1 ? "item" : "items"}`}
					</p>
				</span>
				: Footer && <div className={styles.Footer}>
					<Footer/>
				</div>
			}
		</div>
	);
}