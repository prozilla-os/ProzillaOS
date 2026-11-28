import { Command } from "../command";

export const mkdir = new Command()
	.setManual({
		purpose: "Create a directory",
	})
	.setRequireArgs(true)
	.setExecute(async function(args, { workingDirectory }) {
		const name = args[0];
	
		if (await workingDirectory.findSubFolder(name))
			return;
	
		await workingDirectory.createFolder(name);
		return;
	});