import { isValidInteger, parseOptionalInteger } from "@prozilla-os/shared";
import { EXIT_CODE } from "../../../constants";
import { Command } from "../command";
import { ShellEnvironment } from "../shellEnvironment";
import { Shell } from "../shell";

export const exit = new Command()
	.setManual({
		purpose: "Exit the shell",
		usage: "exit [n]",
		description: "Cause the shell to exit with a status of n. If n is omitted, the exit status is that of the last command executed.",
	})
	.setHandler(async function(this: Command, context) {
		if (context.shell.isInteractive && context.parentEnv === context.shell.env)
			await Shell.printLn(context.stderr, "exit");
		
		if (context.args.length === 0)
			return context.parentEnv.requestExit(parseOptionalInteger(context.parentEnv.get(ShellEnvironment.EXIT_CODE), 0));

		const code = context.args[0];
		if (!isValidInteger(code)) {
			await context.error(`${code}: numeric argument required`);
			return context.parentEnv.requestExit(EXIT_CODE.misuseOfBuiltins);
		}

		if (context.args.length > 1)
			return await context.error("Too many arguments");

		return context.parentEnv.requestExit(Number(code));
	});