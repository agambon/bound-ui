import { useMemo, type ReactNode } from 'react';
import { Accordion as BaseAccordion } from '@base-ui/react/accordion';
import type { HeadingLevel, StatusTone } from '@boundui/contracts/literals';
import { Badge } from '../badge/Badge';
import { ChevronDownIcon } from '../shared/icons';
import styles from './Accordion.module.css';

export interface AccordionBadge {
  readonly label: string;
  readonly tone?: StatusTone | undefined;
}

export interface AccordionItem {
  readonly value: string;
  readonly title: string;
  readonly summary?: string | undefined;
  readonly badge?: AccordionBadge | undefined;
  readonly content: ReactNode;
  readonly disabled?: boolean | undefined;
}

export interface AccordionProps {
  items: readonly AccordionItem[];
  value?: readonly string[] | undefined;
  defaultValue?: readonly string[] | undefined;
  onValueChange?: ((value: string[]) => void) | undefined;
  multiple?: boolean | undefined;
  headingLevel?: HeadingLevel | undefined;
}

export function Accordion({
  items,
  value,
  defaultValue,
  onValueChange,
  multiple = false,
  headingLevel = 3,
}: AccordionProps) {
  const controlledValue = useMemo(() => (value ? [...value] : undefined), [value]);
  const initialValue = useMemo(
    () => (defaultValue ? [...defaultValue] : undefined),
    [defaultValue],
  );

  const renderHeader: BaseAccordion.Header.Props['render'] = ({ children, ...props }) => {
    if (headingLevel === 2) return <h2 {...props}>{children}</h2>;
    if (headingLevel === 4) return <h4 {...props}>{children}</h4>;
    return <h3 {...props}>{children}</h3>;
  };

  return (
    <BaseAccordion.Root<string>
      className={styles.root}
      value={controlledValue}
      defaultValue={initialValue}
      onValueChange={onValueChange ? (next) => onValueChange(next) : undefined}
      multiple={multiple}
    >
      {items.map((item) => (
        <BaseAccordion.Item
          key={item.value}
          value={item.value}
          disabled={item.disabled ?? false}
          className={styles.item}
        >
          <BaseAccordion.Header className={styles.header} render={renderHeader}>
            <BaseAccordion.Trigger className={styles.trigger}>
              <span className={styles.main}>
                <span className={styles.title}>{item.title}</span>
                {item.summary || item.badge ? (
                  <span className={styles.meta}>
                    {item.summary ? <span className={styles.summary}>{item.summary}</span> : null}
                    {item.badge ? <Badge tone={item.badge.tone}>{item.badge.label}</Badge> : null}
                  </span>
                ) : null}
              </span>
              <span className={styles.chevron} aria-hidden="true">
                <ChevronDownIcon />
              </span>
            </BaseAccordion.Trigger>
          </BaseAccordion.Header>
          <BaseAccordion.Panel className={styles.panel}>
            <div className={styles.panelInner}>{item.content}</div>
          </BaseAccordion.Panel>
        </BaseAccordion.Item>
      ))}
    </BaseAccordion.Root>
  );
}
