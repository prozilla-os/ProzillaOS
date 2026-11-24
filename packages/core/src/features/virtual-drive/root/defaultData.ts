import { Theme } from "@prozilla-os/skins";
import { FILE_SCHEMES } from "../../../constants/virtualDrive.const";
import { SystemManager } from "../../system/systemManager";
import { VirtualFile } from "../file";
import { VirtualFolder } from "../folder";
import { VirtualRoot } from "./virtualRoot";
import { WELCOME_MESSAGE } from "../../../constants";

/**
 * Loads default data on the virtual root.
 */
export function loadDefaultData(systemManager: SystemManager, virtualRoot: VirtualRoot) {
	const { skin, appsConfig, virtualDriveConfig } = systemManager;
	const linkedPaths: Record<string, string> = {};
	
	virtualRoot.createFolder("home", (homeFolder) => {
		homeFolder.createFolder("prozilla-os", (userFolder) => {
			userFolder.setAlias("~")
				.createFolder(".config", (configFolder) => {
					configFolder.createFile("desktop", "xml", (file) => {
						file.setContent([
							"<options>",
							`	<wallpaper>${skin.defaultWallpaper}</wallpaper>`,
							"	<show-icons>true</show-icons>",
							"</options>",
						]);
					}).createFile("taskbar", "xml", (file) => {
						file.setContent([
							"<options>",
							`	<pins>${appsConfig.apps.filter((app) => app.pinnedByDefault).map(({ id }) => id).join(",")}</pins>`,
							"</options>",
						]);
					}).createFile("apps", "xml", (file) => {
						file.setContent([
							"<options>",
							`	<startup>${appsConfig.apps.filter((app) => app.launchAtStartup).map(({ id }) => id).join(",")}</startup>`,
							"</options>",
						]);
					}).createFile("theme", "xml", (file) => {
						file.setContent([
							"<options>",
							`	<theme>${skin.defaultTheme ?? Theme.Dark}</theme>`,
							"</options>",
						]);
					});
				});

			if (virtualDriveConfig.defaultData.includePicturesFolder) {
				userFolder.createFolder("Pictures", (picturesFolder) => {
					picturesFolder.setIconUrl(skin.folderIcons.images ?? skin.folderIcons.generic);
					picturesFolder.createFolder("Wallpapers", (wallpapersFolder) => {
						wallpapersFolder.setProtected(true);
						for (let i = 0; i < skin.wallpapers.length; i++) {
							const source = skin.wallpapers[i];
							wallpapersFolder.createFile(`Wallpaper${i + 1}`, "png", (file) => {
								file.setSource(source);
							});
						}
					}).createFile("ProzillaOS", "png", (file) => {
						file.setSource("/assets/banner-logo-title.png");
					}).createFile("Icon", "svg", (file) => {
						file.setSource("/icon.svg");
					}).createFolder("Crumbling City", (crumblingCityFolder) => {
						crumblingCityFolder.createFile("Japan", "png", (file) => {
							file.setSource("https://daisygames.org/media/Games/Crumbling%20City/CrumblingCityRelease.png");
						}).createFile("City Center", "png", (file) => {
							file.setSource("https://daisygames.org/media/Games/Crumbling%20City/Screenshot_City_Firegun.png");
						}).createFile("Farms", "png", (file) => {
							file.setSource("https://daisygames.org/media/Games/Crumbling%20City/Screenshot_Farms_Hammer.png");
						});
					});
					linkedPaths.images = picturesFolder.path;
				});
			}

			if (virtualDriveConfig.defaultData.includeDocumentsFolder) {
				userFolder.createFolder("Documents", (documentsFolder) => {
					documentsFolder.setIconUrl(skin.folderIcons.text ?? skin.folderIcons.generic);
					documentsFolder.createFile("text", "txt", (file) => {
						file.setContent("Hello world!");
					}).createFile("Info", "md", (file) => {
						file.setProtected(true)
							.setSource("/documents/info.md")
							.setIconUrl(skin.fileIcons.info ?? skin.fileIcons.generic);
						linkedPaths.info = file.path;
					}).createFile("Prozilla", "md", (file) => {
						file.setProtected(true)
							.setSource("/documents/prozilla.md");
						linkedPaths.links = file.path;
					});
					linkedPaths.documents = documentsFolder.path;
				});
			}

			if (virtualDriveConfig.defaultData.includeDesktopFolder) {
				userFolder.createFolder("Desktop", (desktopFolder) => {
					desktopFolder.createFileLink("Info.md", (fileLink) => {
						if (fileLink.isLink())
							fileLink.setLinkedPath(linkedPaths.info);
					}).createFileLink("Prozilla.md", (fileLink) => {
						if (fileLink.isLink())
							fileLink.setLinkedPath(linkedPaths.links);
					}).createFolderLink("Pictures", (folderLink) => {
						if (folderLink.isLink())
							folderLink.setLinkedPath(linkedPaths.images);
					}).createFolderLink("Documents", (folderLink) => {
						if (folderLink.isLink())
							folderLink.setLinkedPath(linkedPaths.documents);
					}).createFile("Documentation", undefined, (file) => {
						file.setSource(FILE_SCHEMES.external + "https://os.prozilla.dev/docs/");
					});

					appsConfig.apps.forEach((app) => {
						if (!app.showDesktopIcon)
							return;

						desktopFolder.createFile(app.name, undefined, (file) => {
							file.setSource(FILE_SCHEMES.app + app.id)
								.setIconUrl(app.iconUrl);
						});
					});
				});
			}

			if (virtualDriveConfig.defaultData.includeVideoFolder) {
				userFolder.createFolder("Videos", (videosFolder) => {
					videosFolder.setIconUrl(skin.folderIcons.video ?? skin.folderIcons.generic)
						.createFile("Weezer_Buddy-Holly", "yt", (file) => {
							file.setSource("https://www.youtube.com/watch?v=kemivUKb4f4");
						});
				});
			}
			
			if (virtualDriveConfig.defaultData.includeAudioFolder) {
				userFolder.createFolder("Audio", (audioFolder) => {
					audioFolder.setIconUrl(skin.folderIcons.audio ?? skin.folderIcons.generic)
						.createFile("Andrew-Applepie_Im-So", "ogg", (file) => {
							file.setSource("/assets/audio/Andrew-Applepie_Im-So.ogg");
						})
						.createFile("Andrew-Applepie_Run-Part-2", "ogg", (file) => {
							file.setSource("/assets/audio/Andrew-Applepie_Run-Part-2.ogg");
						});
				});
			}
			
			if (virtualDriveConfig.defaultData.includeAppsFolder) {
				userFolder.createFolder("Apps", (appsFolder) => {
					appsConfig.apps.forEach((app) => {
						appsFolder.createFile(app.name, undefined, (file) => {
							file.setSource(FILE_SCHEMES.app + app.id)
								.setIconUrl(app.iconUrl);
						});
					});
				});
			}

			if (virtualDriveConfig.defaultData.includeScriptsFolder) {
				userFolder.createFolder("Scripts", (scriptsFolder) => {
					scriptsFolder.createFile("fizzbuzz", undefined, (file) => {
						file.setSource("/scripts/fizzbuzz");
					}).createFile("helloworld", undefined, (file) => {
						file.setSource("/scripts/helloworld");
					});
				});
			}

			userFolder.createFile(".poshrc", undefined, (file) => {
				file.setContent(`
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
		virtualDriveConfig.defaultData.loadData?.(virtualRoot);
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
	).then(({ files, folders }: { files: string[], folders: string[] }) => {
		// Add folders
		folders.forEach((folderPath) => {
			const lastSlashIndex = folderPath.lastIndexOf("/");

			if (lastSlashIndex === -1) {
				virtualRoot.createFolder(folderPath);
				return;
			}

			const parentPath = folderPath.substring(0, lastSlashIndex);
			const folderName = folderPath.substring(lastSlashIndex + 1);

			const parentFolder = virtualRoot.navigate(parentPath) as VirtualFolder;
			parentFolder.createFolder(folderName);
		});

		// Add files
		files.forEach((filePath) => {
			if (excludedFiles.includes(filePath))
				return;

			const lastSlashIndex = filePath.lastIndexOf("/");

			const callback = (virtualFile: VirtualFile) => {
				const virtualPath = virtualFile.absolutePath;
				if (virtualPath.startsWith("/public/")) {
					virtualFile.setSource(virtualPath.replace(/^\/public\//, "/"));
				} else {
					virtualFile.setSource(`https://raw.githubusercontent.com/prozilla-os/ProzillaOS/main${virtualPath}`);
				}
			};

			if (lastSlashIndex === -1) {
				const { name, extension } = VirtualFile.splitId(filePath);
				virtualRoot.createFile(name, extension as string | undefined, callback);
				return;
			}

			const parentPath = filePath.substring(0, lastSlashIndex);
			const { name, extension } = VirtualFile.splitId(filePath.substring(lastSlashIndex + 1));

			const parentFolder = virtualRoot.navigate(parentPath) as VirtualFolder;
			parentFolder.createFile(name, extension as string | undefined, callback);
		});
	}).catch(() => {
		console.warn("Failed to load source tree. Make sure the tree data is valid and up-to-date using the fetchRepository script.");
	});
}