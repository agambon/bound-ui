import styles from './Field.module.css';

/**
 * Visual required marker for a control label. Hidden from assistive technology because every
 * control that shows it also carries native `required` or `aria-required`, which screen readers
 * already announce; repeating it in the label would read "required" twice.
 */
export function RequiredMark() {
  return (
    <span className={styles.required} aria-hidden="true">
      *
    </span>
  );
}
