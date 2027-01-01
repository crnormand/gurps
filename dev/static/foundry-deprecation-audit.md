# Foundry Deprecation Audit

Audited on 2026-12-18 against the installed Foundry VTT application code and `gurps_v1/src`.

## High priority

### SceneControlTool `onClick`

Foundry V13 deprecated `SceneControlTool#onClick` in favor of `SceneControlTool#onChange`. The backwards-compatible support is removed in V15.

Replace:

- `onClick: value =>` in `src/module/actor/effect-modifier-control.js:77`
- `onClick: value =>` in `src/module/effects/global-active-effect-data-manager.js:53`

The first class already defines `onChange` next to `onClick`, so the deprecated property can be removed.

## Deprecated framework migration

### Application V1

Foundry V13 deprecated the Application V1 framework and it is scheduled for removal in V16.

The following code still uses global V1 `Application`, V1 `FormApplication`, or `foundry.appv1.api.Application`:

- `src/module/modifier-bucket/bucket-app.js:415`
- `src/module/modifier-bucket/tooltip-window.js:15`
- `src/module/modifier-bucket/resolve-diceroll-app.js:11`
- `src/module/modifier-bucket/select-journals.js:5`
- `src/module/damage/applydamage.js:38`
- `src/module/effects/active-effect-list.js:2`
- `src/module/effects/global-active-effect-data-manager.js:98`
- `src/module/effects/global-active-effect-data-manager.js:223`
- `src/module/actor/effect-modifier-popout.js:84`
- `src/module/actor/effect-modifier-popout.js:515`
- `src/module/actor/splitdr-editor.js:2`
- `src/module/color-character-sheet/color-character-sheet-html.js:35`
- `src/module/chat/slam.js:59`
- `src/module/util/npc-input.js:69`

These classes should be migrated to Application V2 patterns. They also use V1-specific APIs or lifecycle methods, including `defaultOptions`, `getData`, `activateListeners`, `_updateObject`, and `_getHeaderButtons`.

### Dialog V1

`src/module/dev/debugger.js:52` creates a global V1 `Dialog`. Replace it with `foundry.applications.api.DialogV2`.

### Header buttons

`src/module/actor/effect-modifier-popout.js:300` overrides `_getHeaderButtons()` and uses V1 header-button `onclick` properties:

- `src/module/actor/effect-modifier-popout.js:306`
- `src/module/actor/effect-modifier-popout.js:311`
- `src/module/actor/effect-modifier-popout.js:316`

Application V1 header buttons and `_getHeaderButtons()` are part of the deprecated framework.

## Not found

No direct use was found for these explicitly deprecated Foundry APIs:

- `CONFIG.Dice.rollModes`
- `TextEditor.enrichHTML`
- `Ruler#ruler`
- `Ruler#color`

## Scope and caveat

This is a static audit of `gurps_v1/src` plus the deprecation implementations and warning strings in the installed Foundry application. Dynamic third-party modules, generated files, runtime hooks, and APIs embedded in templates or data were not considered proof of deprecation. Runtime Foundry compatibility warnings remain the authoritative check for additional deprecations encountered during gameplay.
