import { useEffect } from 'react';
import { COMMANDS, isEnabled, type Command } from '@/core/commands';
import { ALLOWED_IN_INPUTS, isEditableTarget, normalizeEvent } from '@/core/shortcuts';
import { useUi } from '@/store/uiStore';

/** Un solo listener global: traduce teclas → comandos del registro. */
export function useShortcuts() {
  useEffect(() => {
    const map = new Map<string, Command>();
    for (const c of COMMANDS) c.shortcut?.split('|').forEach((s) => map.set(s, c));

    const onKey = (e: KeyboardEvent) => {
      const combo = normalizeEvent(e);
      if (!combo) return;
      if (useUi.getState().presenting) return; // en presentación las teclas las gestiona <Presentation>
      const cmd = map.get(combo);
      if (!cmd) return;
      const typing = isEditableTarget(e.target);
      if (typing && !ALLOWED_IN_INPUTS.has(combo)) return;
      // Con un diálogo abierto solo funcionan Esc, paleta y atajos
      const dialog = useUi.getState().dialog;
      if (dialog && !['ui.palette', 'ui.shortcuts', 'edit.escape'].includes(cmd.id)) return;
      if (!isEnabled(cmd)) return;
      e.preventDefault();
      void cmd.run();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
