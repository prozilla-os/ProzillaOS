import { ANSI } from "@prozilla-os/shared";
import { Shell } from "../shell";
import { Command } from "../command";
import { ExecutableResolver } from "../executableResolver";
import { EXIT_CODE } from "../../../constants";

export const help = new Command()
	.setExecute(async function(this: Command, args: string[], { stdout, stderr }) {
		if (args.length === 0) {
			const builtins = await ExecutableResolver.getBuiltins();
			const output = builtins.map((command) => {
				if (command.manual?.purpose) {
					return `${command.name} - ${ANSI.fg.green}${ANSI.decoration.dim}${command.manual.purpose}${ANSI.reset}`;
				} else {
					return command.name;
				}
			}).sort().join("\n");

			await Shell.printLn(stdout, output);
			return EXIT_CODE.success;
		}

		const commandName = args[0].toLowerCase();
		const command = await ExecutableResolver.getBuiltin(commandName);

		if (!command)
			return Shell.writeError(stderr, this.name, `${commandName}: Command not found`);
		if (!command.manual?.purpose)
			return Shell.writeError(stderr, this.name, `${commandName}: No manual found`);

		await Shell.printLn(stdout, command.manual.purpose);
	});