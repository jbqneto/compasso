/** The computer key of a button, written on it. Touch screens do not show it. */
export const KeyHint = ({ children }: { children: string }) => <kbd className="key-hint" aria-hidden="true">{children}</kbd>
