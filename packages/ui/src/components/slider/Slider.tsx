import { Slider as BaseSlider } from '@base-ui/react/slider';
import a11y from '../../styles/a11y.module.css';
import styles from './Slider.module.css';

export interface SliderProps {
  label: string;
  labelHidden?: boolean | undefined;
  value?: number | undefined;
  defaultValue?: number | undefined;
  onValueChange?: ((value: number) => void) | undefined;
  min?: number | undefined;
  max?: number | undefined;
  step?: number | undefined;
  showValue?: boolean | undefined;
  formatValue?: ((value: number) => string) | undefined;
  name?: string | undefined;
  disabled?: boolean | undefined;
}

export function Slider({
  label,
  labelHidden,
  value,
  defaultValue,
  onValueChange,
  min = 0,
  max = 100,
  step = 1,
  showValue = true,
  formatValue,
  name,
  disabled,
}: SliderProps) {
  const showHeader = !labelHidden || showValue;

  return (
    <BaseSlider.Root<number>
      className={styles.root}
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange ? (next) => onValueChange(next) : undefined}
      min={min}
      max={max}
      step={step}
      name={name}
      disabled={disabled}
    >
      {showHeader ? (
        <div className={styles.header}>
          <BaseSlider.Label className={labelHidden ? a11y.srOnly : styles.label}>
            {label}
          </BaseSlider.Label>
          {showValue ? (
            <BaseSlider.Value className={styles.value}>
              {formatValue ? (_formatted, values) => formatValue(values[0] ?? min) : undefined}
            </BaseSlider.Value>
          ) : null}
        </div>
      ) : (
        <BaseSlider.Label className={a11y.srOnly}>{label}</BaseSlider.Label>
      )}
      <BaseSlider.Control className={styles.control}>
        <BaseSlider.Track className={styles.track}>
          <BaseSlider.Indicator className={styles.indicator} />
          <BaseSlider.Thumb
            className={styles.thumb}
            getAriaValueText={formatValue ? (_formatted, val) => formatValue(val) : undefined}
          />
        </BaseSlider.Track>
      </BaseSlider.Control>
    </BaseSlider.Root>
  );
}
