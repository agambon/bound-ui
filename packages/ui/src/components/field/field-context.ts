import { createContext, useContext } from 'react';

export interface FieldContextValue {
  /** True when a <Field> already rendered the Base UI root this control should join. */
  readonly insideField: boolean;
  /** Required state the enclosing <Field> passes down to its control. */
  readonly required: boolean;
  /** True when the enclosing <Field> carries an error message. */
  readonly invalid: boolean;
  /** Space-separated description and error element ids for custom controls inside <Field>. */
  readonly describedBy?: string | undefined;
}

export const FieldContext = createContext<FieldContextValue>({
  insideField: false,
  required: false,
  invalid: false,
});

export function useFieldContext(): FieldContextValue {
  return useContext(FieldContext);
}
