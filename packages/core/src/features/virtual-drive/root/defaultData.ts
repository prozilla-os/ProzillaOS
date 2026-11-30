import { Theme } from "@prozilla-os/skins";
import { FILE_SCHEMES } from "../../../constants/virtualDrive.const";
import { SystemManager } from "../../system/systemManager";
import { VirtualFile } from "../file";
import { VirtualRoot } from "./virtualRoot";
import { WELCOME_MESSAGE } from "../../../constants";

/**
 * Loads default data on the virtual root.
 */
export async function loadDefaultData(systemManager: SystemManager, virtualRoot: VirtualRoot) {
	const { skin, appsConfig, virtualDriveConfig } = systemManager;
	const linkedPaths: Record<string, string> = {};
	
	await virtualRoot.createFolder("home", async (homeFolder) => {
		await homeFolder.createFolder("prozilla-os", async (userFolder) => {
			await userFolder.setAlias("~");
			await userFolder.createFolder(".config", async (configFolder) => {
				await configFolder.createFile("desktop", "xml", async (file) => {
					await file.write([
						"<options>",
						`	<wallpaper>${skin.defaultWallpaper}</wallpaper>`,
						"	<show-icons>true</show-icons>",
						"</options>",
					]);
				});
				await configFolder.createFile("taskbar", "xml", async (file) => {
					await file.write([
						"<options>",
						`	<pins>${appsConfig.apps.filter((app) => app.pinnedByDefault).map(({ id }) => id).join(",")}</pins>`,
						"</options>",
					]);
				});
				await configFolder.createFile("apps", "xml", async (file) => {
					await file.write([
						"<options>",
						`	<startup>${appsConfig.apps.filter((app) => app.launchAtStartup).map(({ id }) => id).join(",")}</startup>`,
						"</options>",
					]);
				});
				await configFolder.createFile("theme", "xml", async (file) => {
					await file.write([
						"<options>",
						`	<theme>${skin.defaultTheme ?? Theme.Dark}</theme>`,
						"</options>",
					]);
				});
			});

			if (virtualDriveConfig.defaultData.includePicturesFolder) {
				await userFolder.createFolder("Pictures", async (picturesFolder) => {
					await picturesFolder.setIconUrl(skin.folderIcons.images ?? skin.folderIcons.generic);
					await picturesFolder.createFolder("Wallpapers", async (wallpapersFolder) => {
						await wallpapersFolder.setProtected(true);
						for (let i = 0; i < skin.wallpapers.length; i++) {
							const source = skin.wallpapers[i];
							await wallpapersFolder.createFile(`Wallpaper${i + 1}`, "png", async (file) => {
								await file.setSource(source);
							});
						}
					});
					await picturesFolder.createFile("ProzillaOS", "png", async (file) => {
						await file.setSource("/assets/banner-logo-title.png");
					});
					await picturesFolder.createFile("Icon", "svg", async (file) => {
						await file.setSource("/icon.svg");
					});
					await picturesFolder.createFolder("Crumbling City", async (crumblingCityFolder) => {
						await crumblingCityFolder.createFile("Japan", "png", async (file) => {
							await file.setSource("https://daisygames.org/media/Games/Crumbling%20City/CrumblingCityRelease.png");
						});
						await crumblingCityFolder.createFile("City Center", "png", async (file) => {
							await file.setSource("https://daisygames.org/media/Games/Crumbling%20City/Screenshot_City_Firegun.png");
						});
						await crumblingCityFolder.createFile("Farms", "png", async (file) => {
							await file.setSource("https://daisygames.org/media/Games/Crumbling%20City/Screenshot_Farms_Hammer.png");
						});
					});
					linkedPaths.images = picturesFolder.path;
				});
			}

			if (virtualDriveConfig.defaultData.includeDocumentsFolder) {
				await userFolder.createFolder("Documents", async (documentsFolder) => {
					await documentsFolder.setIconUrl(skin.folderIcons.text ?? skin.folderIcons.generic);
					await documentsFolder.createFile("text", "txt", async (file) => {
						await file.write("Hello world!");
					});
					await documentsFolder.createFile("Info", "md", async (file) => {
						await file.setProtected(true);
						await file.setSource("/documents/info.md");
						await file.setIconUrl(skin.fileIcons.info ?? skin.fileIcons.generic);
						linkedPaths.info = file.path;
					});
					await documentsFolder.createFile("Prozilla", "md", async (file) => {
						await file.setProtected(true);
						await file.setSource("/documents/prozilla.md");
						linkedPaths.links = file.path;
					});
					linkedPaths.documents = documentsFolder.path;
				});
			}

			if (virtualDriveConfig.defaultData.includeDesktopFolder) {
				await userFolder.createFolder("Desktop", async (desktopFolder) => {
					await desktopFolder.createFileLink("Info.md", async (fileLink) => {
						if (fileLink.isLink())
							await fileLink.setLinkedPath(linkedPaths.info);
					});
					await desktopFolder.createFileLink("Prozilla.md", async (fileLink) => {
						if (fileLink.isLink())
							await fileLink.setLinkedPath(linkedPaths.links);
					});
					await desktopFolder.createFolderLink("Pictures", async (folderLink) => {
						if (folderLink.isLink())
							await folderLink.setLinkedPath(linkedPaths.images);
					});
					await desktopFolder.createFolderLink("Documents", async (folderLink) => {
						if (folderLink.isLink())
							await folderLink.setLinkedPath(linkedPaths.documents);
					});
					await desktopFolder.createFile("Documentation", undefined, async (file) => {
						await file.setSource(FILE_SCHEMES.external + "https://os.prozilla.dev/docs/");
					});

					await Promise.all(appsConfig.apps.map(async (app) => {
						if (!app.showDesktopIcon)
							return;

						await desktopFolder.createFile(app.name, undefined, async (file) => {
							await file.setSource(FILE_SCHEMES.app + app.id);
							await file.setIconUrl(app.iconUrl ?? undefined);
						});
					}));
				});
			}

			if (virtualDriveConfig.defaultData.includeVideoFolder) {
				await userFolder.createFolder("Videos", async (videosFolder) => {
					await videosFolder.setIconUrl(skin.folderIcons.video ?? skin.folderIcons.generic);
					await videosFolder.createFile("Weezer_Buddy-Holly", "yt", async (file) => {
						await file.setSource("https://www.youtube.com/watch?v=kemivUKb4f4");
					});
				});
			}
			
			if (virtualDriveConfig.defaultData.includeAudioFolder) {
				await userFolder.createFolder("Audio", async (audioFolder) => {
					await audioFolder.setIconUrl(skin.folderIcons.audio ?? skin.folderIcons.generic);
					await audioFolder.createFile("Andrew-Applepie_Im-So", "ogg", async (file) => {
						await file.setSource("/assets/audio/Andrew-Applepie_Im-So.ogg");
					});
					await audioFolder.createFile("Andrew-Applepie_Run-Part-2", "ogg", async (file) => {
						await file.setSource("/assets/audio/Andrew-Applepie_Run-Part-2.ogg");
					});
				});
			}
			
			if (virtualDriveConfig.defaultData.includeAppsFolder) {
				await userFolder.createFolder("Apps", async (appsFolder) => {
					await Promise.all(appsConfig.apps.map(async (app) => {
						await appsFolder.createFile(app.name, undefined, async (file) => {
							await file.setSource(FILE_SCHEMES.app + app.id);
							await file.setIconUrl(app.iconUrl ?? undefined);
						});
					}));
				});
			}

			if (virtualDriveConfig.defaultData.includeScriptsFolder) {
				await userFolder.createFolder("Scripts", async (scriptsFolder) => {
					await scriptsFolder.createFile("fizzbuzz", undefined, async (file) => {
						await file.setSource("/scripts/fizzbuzz");
					});
					await scriptsFolder.createFile("helloworld", undefined, async (file) => {
						await file.setSource("/scripts/helloworld");
					});
				});
			}

			await userFolder.createFile(".poshrc", undefined, async (file) => {
				await file.write(`#!/bin/env posh

# Welcome message
${WELCOME_MESSAGE.split("\n").map((line) => `echo "${line}"`).join("\n")}

# Aliases
alias la="ls -a"
`);
			});
		});
	});

	if (virtualDriveConfig.defaultData.includeSourceTree)
		loadSourceTree(virtualRoot);

	try {
		await virtualDriveConfig.defaultData.loadData?.(virtualRoot);
	} catch (error) {
		console.error(error);
	}
}

// Create files and folders based on repository tree
function loadSourceTree(virtualRoot: VirtualRoot) {
	const excludedFiles = [
		"/public/config/tree.json",
	];

	void fetch("/config/tree.json").then((response) => 
		response.json()
	).then(async ({ files, folders }: { files: string[], folders: string[] }) => {
		// Add folders
		await Promise.all(folders.map(async (folderPath) => {
			const lastSlashIndex = folderPath.lastIndexOf("/");

			if (lastSlashIndex === -1) {
				await virtualRoot.createFolder(folderPath);
				return;
			}

			const parentPath = folderPath.substring(0, lastSlashIndex);
			const folderName = folderPath.substring(lastSlashIndex + 1);

			const parentFolder = await virtualRoot.navigateToFolder(parentPath);
			if (parentFolder)
				await parentFolder.createFolder(folderName);
		}));

		// Add files
		await Promise.all(files.map(async (filePath) => {
			if (excludedFiles.includes(filePath))
				return;

			const lastSlashIndex = filePath.lastIndexOf("/");

			const callback = async (virtualFile: VirtualFile) => {
				const virtualPath = virtualFile.absolutePath;
				if (virtualPath.startsWith("/public/")) {
					await virtualFile.setSource(virtualPath.replace(/^\/public\//, "/"));
				} else {
					await virtualFile.setSource(`https://raw.githubusercontent.com/prozilla-os/ProzillaOS/main${virtualPath}`);
				}
			};

			if (lastSlashIndex === -1) {
				const { name, extension } = VirtualFile.splitId(filePath);
				await virtualRoot.createFile(name, extension ?? undefined, callback);
				return;
			}

			const parentPath = filePath.substring(0, lastSlashIndex);
			const { name, extension } = VirtualFile.splitId(filePath.substring(lastSlashIndex + 1));

			const parentFolder = await virtualRoot.navigateToFolder(parentPath);
			if (parentFolder)
				await parentFolder.createFile(name, extension ?? undefined, callback);
		}));
	}).catch(() => {
		console.warn("Failed to load source tree. Make sure the tree data is valid and up-to-date using the fetchRepository script.");
	});
}