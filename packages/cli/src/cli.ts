#!/usr/bin/env node

import { ExecutableResolver, Shell } from "@prozilla-os/core";
import { HeadlessShell } from "./features";
import { Command } from "@commander-js/extra-typings";
import { existsSync } from "node:fs";
import { Ansi } from "@prozilla-os/shared/logging";
import { version } from "../package.json";
import { toMountedPath } from "./features/virtual-drive/mount.utils";

process.title = Shell.NAME;

function notFound(path: string): never {
	error(`${path}: ${Shell.INVALID_PATH_ERROR}`);
}

function error(message: string): never {
	process.stderr.write(Ansi.red(`${Shell.NAME}: ${message}\n`));
	process.exit(1);
}

await ExecutableResolver.loadBuiltins();
const posh = ExecutableResolver.getBuiltin("posh");
if (!posh)
	error("Failed to resolve executable");

const program = new Command();
program.name(Shell.NAME);
if (posh.manual?.description)
	program.description(posh.manual.description);
if (posh.manual?.usage)
	program.usage(posh.manual.usage.replace("posh ", ""));

program
	.allowExcessArguments(true)
	.allowUnknownOption(true)
	.option("-c", posh.getOption("c")?.description)
	.option("-d, --dry-run")
	.version(version, "-v, --version")
	.action(async (options) => {
		const shell = await HeadlessShell.create(options.dryRun, process.cwd());
		const args = program.args;

		const resolveInput = async () => {
			if (options.c) {
				if (!args.length)
					error("-c: Option requires an argument");

				return (args.length > 1 ? args.map(HeadlessShell.quote) : args).join(" ");
			}

			if (!args.length)
				return undefined;

			const [path, ...scriptArgs] = args;

			if (!existsSync(path))
				notFound(path);

			const mountedPath = await toMountedPath(path);
			const file = await shell.config.virtualRoot.navigateToFile(mountedPath);

			if (file == null)
				notFound(path);

			shell.env.setCommandArguments(mountedPath, scriptArgs);
			return file;
		};

		const exitCode = await shell.start(await resolveInput());
		process.exit(exitCode);
	});

program.parse(process.argv);