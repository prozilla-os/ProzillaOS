import { ChangeEventHandler, ReactElement } from "react";
import styles from "./FileExplorer.module.css";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faDownload } from "@fortawesome/free-solid-svg-icons";
import { VirtualFolder, VirtualFile } from "@prozilla-os/core";

interface ImportButtonProps {
	directory: VirtualFolder | null;
}

export function ImportButton({ directory }: ImportButtonProps): ReactElement {
	const onChange: ChangeEventHandler<HTMLInputElement> = (event) => {
		const files = event.target.files;

		if (files == null)
			return;

		Array.from(files).forEach((file: File) => {
			const { name, extension } = VirtualFile.splitId(file.name);

			const reader = new FileReader();
			reader.onload = () => {
				const { result } = reader;

				// Create a file with the same name and extension, with a base64 string as a source
				void directory?.createFile(name, extension, async (virtualFile) => {
					await virtualFile.setSource(result as string);
				});
			};
			reader.readAsDataURL(file);
		});
	};

	return <label title="Import" tabIndex={0} className={styles.IconButton}>
		<input
			type="file"
			id="import"
			multiple
			style={{ display: "none" }}
			onChange={onChange}
			disabled={directory === null}
		/>
		<FontAwesomeIcon icon={faDownload}/>
	</label>;
}