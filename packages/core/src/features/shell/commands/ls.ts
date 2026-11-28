import { VirtualFolder } from "../../virtual-drive";
import { Shell } from "../shell";
import { Command } from "../command";
import { ANSI } from "@prozilla-os/shared";

export const ls = new Command()
	.setManual({
		purpose: "List directory contents",
		usage: "ls [options] [files]",
		description: "List information about directories or files (the current directory by default).",
	})
	.addOption({
		short: "a",
		long: "all",
		description: "Do not ignore entries starting with .",
	})
	.setExecute(async function(this: Command, args, { workingDirectory, stdout, stderr, options }) {
		let directory: VirtualFolder | null = workingDirectory;
		if (args.length)
			directory = await workingDirectory.navigateToFolder(args[0]);
	
		if (!directory)
			return Shell.writeError(stderr, this.name, `Cannot access '${args[0]}': No such file or directory`);
	
		const showHidden = options.includes("a");
		const folderNames = (await directory.getSubFolders(showHidden)).map((folder) => `${ANSI.fg.blue}${folder.id}${ANSI.reset}`);
		const fileNames = (await directory.getFiles(showHidden)).map((file) => file.id);
	
		const contents = folderNames.concat(fileNames);
	
		if (contents.length)
			await Shell.printLn(stdout, contents.sort().join("  "));
	});