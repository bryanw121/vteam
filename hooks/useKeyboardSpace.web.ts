/** Web: the browser moves its own page for the keyboard, and scrolls to the focused field, so there is no room to make (see useKeyboardSpace.ts). */
export const useKeyboardUp = () => false
export const onKeyboard = () => () => {}
export const keyboardTop = () => 0
export const useFieldInView = <T,>(given?: T) => ({ scrollProps: given ? { ref: given } : {} })
export const useFormInView = (_above?: number) => ({ scrollProps: {}, formRef: undefined, onFormLayout: undefined, buttonRef: undefined })
