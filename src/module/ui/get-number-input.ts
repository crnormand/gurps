interface GetNumberInputOptions {
  title: string
  headerText: string
  promptText: string
  label: string
  okLabel?: string
  value: number
  min?: number
  max?: number
  step?: number
}

/**
 * Prompt the user for a number.
 * @returns The number, or null if the user closed the dialog, left the input blank, or the dialog failed.
 */
async function GetNumberInput(options: GetNumberInputOptions): Promise<number | null> {
  try {
    const value = await foundry.applications.api.DialogV2.prompt({
      window: { title: options.title },
      content: await foundry.applications.handlebars.renderTemplate('systems/gurps/templates/ui/get-number-input.hbs', {
        headerText: options.headerText,
        promptText: options.promptText,
        label: options.label,
        value: options.value || 1,
        min: options.min || 1,
        max: options.max ?? 100,
        step: options.step ?? 1,
      }),
      ok: {
        label: options.okLabel || 'GURPS.submit',
        callback: (_event: Event, button: HTMLButtonElement, _dialog: foundry.applications.api.DialogV2.Any) =>
          (button.form!.elements as any).number.valueAsNumber,
      },
    })

    return Number.isFinite(value) ? value : null
  } catch (err) {
    console.error('GetNumberInput: failed to open or process number input dialog.', err)

    return null
  }
}

export { GetNumberInput, type GetNumberInputOptions }
