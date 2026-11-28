import { Button, IMAGE_EXTENSIONS, SettingsManager, useAsyncEffect, useStringSetting, useSystemManager, useVirtualFolder, useWindowedModal, utilStyles, VirtualFile } from "@prozilla-os/core";
import styles from "../../Settings.module.css";
import { FileSelectorMode, fileExplorer } from "@prozilla-os/file-explorer";
import { WALLPAPERS_PATH } from "../../../constants/settings.const";
import { useState } from "react";

export function WallpaperSettings() {
	const { modalsConfig } = useSystemManager();
	const [wallpaper, setWallpaper] = useStringSetting(SettingsManager.VIRTUAL_PATHS.desktop, "wallpaper");
	const { openWindowedModal } = useWindowedModal();
	const folder = useVirtualFolder(WALLPAPERS_PATH);
	const [files, setFiles] = useState<VirtualFile[]>([]);

	useAsyncEffect(async () => {
		if (folder)
			setFiles(await folder.getFiles());
	}, [folder]);

	return <div className={styles.Option}>
		<p className={styles.Label}>Wallpaper</p>
		<Button
			className={`${styles.Button} ${utilStyles.TextBold}`}
			onClick={() => {
				openWindowedModal({
					size: modalsConfig.defaultFileSelectorSize,
					Modal: (props: object) => <fileExplorer.WindowContent
						type={FileSelectorMode.Single}
						allowedFormats={IMAGE_EXTENSIONS}
						onFinish={(file: VirtualFile) => {
							if (file.source != null)
								setWallpaper(file.source);
						}}
						{...props}
					/>,
				});
			}}
		>
			Browse
		</Button>
		<div className={`${styles.Input} ${styles.ImageSelectContainer}`}>
			{files.map(({ id, source }) =>
				<label className={styles.ImageSelect} key={id}>
					<input
						type="radio"
						value={source ?? ""}
						aria-label="Wallpaper image"
						checked={source === wallpaper}
						onChange={(event) => setWallpaper(event.target.value)}
						tabIndex={0}
					/>
					<img src={source ?? ""} alt={id} draggable="false"/>
				</label>
			)}
		</div>
	</div>;
}