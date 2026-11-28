import { FILE_SCHEMES, removeUrlProtocol, VirtualDriveConfig, VirtualRoot } from "prozilla-os";
import { PROJECTS } from "../constants/projects";
import { BLOG } from "../constants/blog";
import { LINKS } from "../constants/links";

async function loadData(virtualRoot: VirtualRoot) {
	const userFolder = await virtualRoot.navigateToHome();

	await userFolder.createFolder("Desktop", async (desktopFolder) => {
		await desktopFolder.createFolder("Projects", async (projectsFolder) => {
			await Promise.all(PROJECTS.map(async (project) => {
				await projectsFolder.createFolder(project.title, async (projectFolder) => {
					await projectFolder.createFile("About", "md", async (file) => {
						await file.setSource(project.document);
					});
					await projectFolder.createFile(project.url, undefined, async (file) => {
						await file.setSource(project.url);
					});
				});
			}));
		});

		await desktopFolder.createFolder("Blog", async (blogFolder) => {
			await Promise.all(BLOG.map(async (post) => {
				await blogFolder.createFile(post.title, "md", async (file) => {
					await file.setSource(post.document);
				});
			}));
		});

		await desktopFolder.createFolder("Links", async (linksFolder) => {
			await Promise.all(LINKS.map(async (link) => {
				await linksFolder.createFile(removeUrlProtocol(link.url), undefined, async (file) => {
					await file.setIconUrl(link.icon);
					await file.setSource(FILE_SCHEMES.external + link.url);
				});
			}));
		});

		await desktopFolder.createFile("AboutMe", "md", async (file) => {
			await file.setSource("documents/about-me.md");
		});
	});
}

export const virtualDriveConfig = new VirtualDriveConfig({
	saveData: false,
	defaultData: {
		includeDesktopFolder: false,
		includeDocumentsFolder: false,
		includePicturesFolder: false,
		includeSourceTree: false,
		includeAppsFolder: false,
		loadData,
	},
});
