import { FC, MouseEvent, useCallback } from "react";
import { ActionsProps } from "../../components/actions/Actions";
import { useModalsManager } from "./modalsManagerContext";
import { Modal } from "../../features/modals/modal";
import { ActionsManager } from "../../features/actions/actionsManager";
import { Vector2 } from "@prozilla-os/shared";

export interface UseContextMenuParams {
	/** The component with the actions of the context menu. */
	Actions: FC<ActionsProps>;
}

export type ContextMenuHandler<T> = (event: MouseEvent<HTMLElement, MouseEvent>, params: T) => Modal;

export function useManualContextMenu<T = unknown>() {
	const modalsManager = useModalsManager();

	const openContextMenu = useCallback((position: Vector2, Actions: FC<ActionsProps>, params: T) => {
		const newModal = new Modal(Actions)
			.setPosition(position)
			.setProps({
				triggerParams: params,
				mode: ActionsManager.MODES.contextMenu,
				onAnyTrigger: () => {
					newModal.close();
				},
			});

		modalsManager?.open(newModal);
		return newModal;
	}, [modalsManager]);

	return { openContextMenu };
}

/**
 * Creates a function that handles the opening of a custom context menu and a component that listens for keyboard shortcuts.
 */
export function useContextMenu<T = unknown>({ Actions }: UseContextMenuParams) {
	const modalsManager = useModalsManager();
	const { openContextMenu } = useManualContextMenu<T>();

	// Open a new modal when context menu is triggered
	const onContextMenu: ContextMenuHandler<T> = useCallback((event: MouseEvent<HTMLElement, MouseEvent>, params: T) => {
		event.preventDefault();
		event.stopPropagation();

		let positionX = event.clientX;
		let positionY = event.clientY;

		if (modalsManager?.containerRef?.current != null) {
			const containerRect = modalsManager.containerRef.current.getBoundingClientRect();
			positionX -= containerRect.x;
			positionY -= containerRect.y / 2;
		}

		return openContextMenu(new Vector2(positionX, positionY), Actions, params);
	}, [Actions, modalsManager]);

	const ShortcutsListener = () => <Actions mode={ActionsManager.MODES.shortcutsListener}/>;

	return { onContextMenu, ShortcutsListener };
}