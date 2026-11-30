import { ReactElement, useEffect, useRef, useState } from "react";
import styles from "./DirectoryList.module.css";
import { ImagePreview } from "./ImagePreview";
import { VirtualFile } from "../../../features/virtual-drive/file";
import { VirtualFolder } from "../../../features/virtual-drive/folder";
import { Interactable } from "../interactable/Interactable";
import { useClassNames } from "../../../hooks/_utils/classNames";
import { removeFromArray, Vector2 } from "@prozilla-os/shared";
import { VirtualBase } from "../../../features/virtual-drive/virtualBase";
import { useAsyncEffect } from "../../../hooks";

export interface OnSelectionChangeParams {
	/** The selected files. */
	files?: string[];
	/** The selected folders. */
	folders?: string[];
	/** The directory the selection was made in. */
	directory?: VirtualFolder;
};

export type FileEventHandler = (event: Event, file: VirtualFile) => void;
export type FolderEventHandler = (event: Event, folder: VirtualFolder) => void;

export interface DirectoryListProps {
	/** The directory to display. */
	directory: VirtualFolder;
	/** Whether to show hidden files and folders. */
	showHidden?: boolean;
	/** `className` prop for folders. */
	folderClassName?: string;
	/** `className` prop for files. */
	fileClassName?: string;
	/** `className` prop for this component. */
	className?: string;
	/** Function that handles context menu interactions on files. */
	onContextMenuFile?: FileEventHandler;
	/** Function that handles context menu interactions on folders. */
	onContextMenuFolder?: FolderEventHandler;
	/** Function that handles file opening events. */
	onOpenFile?: FileEventHandler;
	/** Function that handles folder opening events. */
	onOpenFolder?: FolderEventHandler;
	/** Whether to allow multiple files and folders to be selected at the same time. */
	allowMultiSelect?: boolean;
	/** Function that handles selection changes. */
	onSelectionChange?: (params: OnSelectionChangeParams) => void;
	[key: string]: unknown;
}

/**
 * Component that displays the contents of a directory.
 */
export function DirectoryList({
	directory,
	showHidden = false,
	folderClassName,
	fileClassName,
	className,
	onContextMenuFile,
	onContextMenuFolder,
	onOpenFile,
	onOpenFolder,
	allowMultiSelect = true,
	onSelectionChange,
	...props
}: DirectoryListProps): ReactElement | null {
	const [folders, setFolders] = useState<VirtualFolder[]>([]);
	const [files, setFiles] = useState<VirtualFile[]>([]);
	const [selectedFolders, setSelectedFolders] = useState<string[]>([]);
	const [selectedFiles, setSelectedFiles] = useState<string[]>([]);

	const ref = useRef<HTMLDivElement>(null);
	const [rectSelectStart, setRectSelectStart] = useState<Vector2 | null>(null);
	const [rectSelectEnd, setRectSelectEnd] = useState<Vector2 | null>(null);

	useEffect(() => {
		onSelectionChange?.({ files: selectedFiles, folders: selectedFolders, directory });
	}, [directory, onSelectionChange, selectedFiles, selectedFolders]);

	const clearSelection = () => {
		setSelectedFolders([]);
		setSelectedFiles([]);
	};
	
	useEffect(() => {
		clearSelection();
	}, [directory]);

	useEffect(() => {
		const onMoveRectSelect = (event: MouseEvent) => {
			if (rectSelectStart == null)
				return;
	
			event.preventDefault();
			setRectSelectEnd({ x: event.clientX, y: event.clientY } as Vector2);
		};
		const onStopRectSelect = (event: MouseEvent) => {
			if (rectSelectStart == null || rectSelectEnd == null) {
				setRectSelectStart(null);
				setRectSelectEnd(null);
				return;
			}
	
			event.preventDefault();
			setRectSelectStart(null);
			setRectSelectEnd(null);
		};

		document.addEventListener("mousemove", onMoveRectSelect);
		document.addEventListener("mouseup", onStopRectSelect);

		return () => {
			document.removeEventListener("mousemove", onMoveRectSelect);
			document.removeEventListener("mouseup", onStopRectSelect);
		};
	});

	useAsyncEffect(async (signal) => {
		const handleUpdate = async () => {
			const newFolders = [...await directory.getFolders(showHidden)];
			const newFiles = [...await directory.getFiles(showHidden)];

			if (signal.aborted)
				return;

			setFolders(newFolders);
			setFiles(newFiles);

			// Drop selected items that no longer exist in the directory
			const folderIds = new Set(newFolders.map((folder) => folder.id));
			const fileIds = new Set(newFiles.map((file) => file.id));

			setSelectedFolders((folders) => folders.filter((id) => folderIds.has(id)));
			setSelectedFiles((files) => files.filter((id) => fileIds.has(id)));
		};

		await handleUpdate();

		if (signal.aborted)
			return;

		directory.on(VirtualBase.COMMIT_EVENT, handleUpdate);

		return () => {
			directory.off(VirtualBase.COMMIT_EVENT, handleUpdate);
		};
	}, [directory, showHidden]);

	const selectFolder = (folder: VirtualFolder, exclusive = false) => {
		if (!allowMultiSelect)
			exclusive = true;
		setSelectedFolders(exclusive ? [folder.id] : [...selectedFolders, folder.id]);
		if (exclusive)
			setSelectedFiles([]);
	};

	const selectFile = (file: VirtualFile, exclusive = false) => {
		if (!allowMultiSelect)
			exclusive = true;
		setSelectedFiles(exclusive ? [file.id] : [...selectedFiles, file.id]);
		if (exclusive)
			setSelectedFolders([]);
	};

	const deselectFolder = (folder: VirtualFolder) => {
		const newFolders = [...selectedFolders];
		removeFromArray(folder.id, newFolders);
		setSelectedFolders(newFolders);
	};

	const deselectFile = (file: VirtualFile) => {
		const newFiles = [...selectedFiles];
		removeFromArray(file.id, newFiles);
		setSelectedFiles(newFiles);
	};

	const onStartRectSelect = (event: React.MouseEvent) => {
		event.preventDefault();
		setRectSelectStart({ x: event.clientX, y: event.clientY } as Vector2);
	};

	const getRectSelectStyle = () => {
		let x: number, y: number, width: number, height: number = 0;

		if (ref.current == null || rectSelectStart == null || rectSelectEnd == null)
			return { top: 0, left: 0, width: 0, height: 0 };

		const containerRect = ref.current.getBoundingClientRect();

		if (rectSelectStart.x < rectSelectEnd.x) {
			x = rectSelectStart.x;
			width = rectSelectEnd.x - rectSelectStart.x;
		} else {
			x = rectSelectEnd.x;
			width = rectSelectStart.x - rectSelectEnd.x;
		}
		if (rectSelectStart.y < rectSelectEnd.y) {
			y = rectSelectStart.y;
			height = rectSelectEnd.y - rectSelectStart.y;
		} else {
			y = rectSelectEnd.y;
			height = rectSelectStart.y - rectSelectEnd.y;
		}

		x -= containerRect.x;
		y -= containerRect.y;
		

		return { top: y, left: x, width, height };
	};

	const classNames = [styles.DirectoryList];
	const folderClassNames = [styles.FolderButton];
	const fileClassNames = [styles.FileButton];

	if (className)
		classNames.push(className);
	if (folderClassName)
		folderClassNames.push(folderClassName);
	if (fileClassName)
		fileClassNames.push(fileClassName);

	folderClassName = useClassNames(folderClassNames, "DirectoryList", "Folder");
	fileClassName = useClassNames(fileClassNames, "DirectoryList", "File");

	return <div
		ref={ref}
		className={useClassNames(classNames, "DirectoryList")}
		onClick={clearSelection}
		onMouseDown={onStartRectSelect}
		{...props}
	>
		{rectSelectStart != null && rectSelectEnd != null
			? <div className={styles.SelectionRect} style={getRectSelectStyle()}/>
			: null
		}
		{folders.map((folder) => 
			<Interactable
				key={folder.id}
				tabIndex={0}
				className={folderClassName}
				data-selected={selectedFolders.includes(folder.id)}
				onContextMenu={(event: MouseEvent) => {
					onContextMenuFolder?.(event, folder);
				}}
				onClick={(event: MouseEvent) => {
					selectFolder(folder, !event.ctrlKey);
				}}
				onDoubleClick={(event: MouseEvent) => {
					onOpenFolder?.(event, folder);
					deselectFolder(folder);
				}}
			>
				<div className={styles.FolderIcon}>
					<ImagePreview source={folder.getIconUrl()} onError={() => { void folder.setIconUrl(undefined); }}/>
				</div>
				<p>{folder.name}</p>
			</Interactable>
		)}
		{files.map((file) => 
			<Interactable
				key={file.id}
				tabIndex={0}
				className={fileClassName}
				data-selected={selectedFiles.includes(file.id)}
				onContextMenu={(event: MouseEvent) => {
					onContextMenuFile?.(event, file);
				}}
				onClick={(event: MouseEvent) => {
					selectFile(file, !event.ctrlKey);
				}}
				onDoubleClick={(event: MouseEvent) => {
					onOpenFile?.(event, file);
					deselectFile(file);
				}}
			>
				<div className={styles.FileIcon}>
					<ImagePreview source={file.getIconUrl()} onError={() => { void file.setIconUrl(undefined); }}/>
				</div>
				<p>{file.id}</p>
			</Interactable>
		)}
	</div>;
}