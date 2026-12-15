import type { ReactNode } from 'react';
import { Field as BaseField } from '@base-ui/react/field';
import a11y from '../../styles/a11y.module.css';
import control from '../../styles/control.module.css';
import { useFieldContext } from './field-context';
import { RequiredMark } from './RequiredMark';

interface LabeledControlProps {
  label: string;
  labelHidden: boolean | undefined;
  required: boolean;
  children: ReactNode;
}

/**
 * Pairs a Base UI label with one text control. Inside <Field> both join the field's root, which
 * links the label, description, error, and validity to the control. Standalone they open their own
 * root so the label still targets the control through `htmlFor` with the same spacing.
 */
export function LabeledControl({ label, labelHidden, required, children }: LabeledControlProps) {
  const field = useFieldContext();
  const content = (
    <>
      <BaseField.Label className={labelHidden ? a11y.srOnly : control.label}>
        {label}
        {required ? <RequiredMark /> : null}
      </BaseField.Label>
      {children}
    </>
  );
  return field.insideField ? (
    content
  ) : (
    <BaseField.Root className={control.stack}>{content}</BaseField.Root>
  );
}
