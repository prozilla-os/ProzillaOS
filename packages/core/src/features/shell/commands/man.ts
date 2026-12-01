import { Ansi, ANSI } from "@prozilla-os/shared";
import { Shell } from "../shell";
import { Command } from "../command";
import { ExecutableResolver } from "../executableResolver";

const MARGIN = 5;

export const man = new Command()
	.setRequireArgs(true)
	.setManual({
		purpose: "Show system reference manuals",
		usage: "man [options] page\n"
			+ "man -k [options] regexp",
		description: "Each page arguments given to man is normally the name of a command.\n"
			+ "The manual page associated with this command is then found and displayed.",
	})
	.addOption({
		short: "k",
		long: "apropos",
		description: "Search for manual page using regexp",
	})
	.setExecute(async function(this: Command, args, { options, stdout, stderr }) {
		// Search function
		if (options.includes("k")) {
			const builtins = await ExecutableResolver.getBuiltins();
			const commands = builtins.filter((builtin) => builtin.name.match(args[0].toLowerCase()));
			const output = commands.map((command) => {
				if (command.manual?.purpose) {
					return `${command.name} - ${command.manual.purpose}`;
				} else {
					return command.name;
				}
			}).sort().join("\n");

			await Shell.printLn(stdout, output);
			return;
		}

		const commandName = args[0].toLowerCase();
		const command = await ExecutableResolver.getBuiltin(commandName);

		if (!command)
			return Shell.writeError(stderr, this.name, `${commandName}: Command not found`);

		const manual = command.manual;

		const formatText = (text: string) => {
			const lines = text.split("\n").map((line) => " ".repeat(MARGIN) + line);
			return lines.join("\n");
		};

		const sections = [["NAME"]];

		if (manual?.purpose) {
			sections[0].push(formatText(`${command.name} - ${ANSI.decoration.dim}${Ansi.yellow(manual.purpose)}`));
		} else {
			sections[0].push(formatText(command.name));
		}

		if (manual?.usage) {
			sections.push([
				"SYNOPSIS",
				formatText(manual.usage),
			]);
		}
		
		if (manual?.description) {
			sections.push([
				"DESCRIPTION",
				formatText(manual.description),
			]);
		}

		if (command.options.length) {
			sections.push([
				"OPTIONS",
				formatText(command.options.map(({ short, long, input, description }) => {
					const optionSyntax = [];
					if (short) {
						optionSyntax.push("-" + short);
					}
					if (long) {
						optionSyntax.push("--" + long);
					}

					let option = optionSyntax.join(", ");
					if (input) {
						option += " " + Ansi.dim(input);
					}
					if (description) {
						option += " " + Ansi.dim(Ansi.yellow(description));
					}
					
					return option;
				}).join("\n")),
			]);
		}

		if (command.aliases.length) {
			sections.push([
				"ALIASES",
				formatText(command.aliases.join("\n")),
			]);
		}

		if (sections.length <= 2)
			return Shell.writeError(stderr, this.name, `${commandName}: No manual found`);

		const output = sections.map((section) => {
			section[0] = Ansi.yellow(section[0]);
			return section.join("\n");
		}).join("\n\n");

		await Shell.printLn(stdout, output);
	});