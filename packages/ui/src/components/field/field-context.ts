import { createContext, useContext } from 'react';

export interface FieldContextValue {
  /** True when a <Field> already rendered the Base UI root this control should join. */
  readonly insideField: boolean;
  /** Required state the enclosing <Field> passes down to its control. */
  readonly required: boolean;
}

export const FieldContext = createContext<FieldContextValue>({
  insideField: false,
  required: false,
});

export function useFieldContext(): FieldContextValue {
  return useContext(FieldContext);
}
