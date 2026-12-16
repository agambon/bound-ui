import { useState } from 'react';
import { Accordion, AlertDialog, Badge, Card, NumberField, Slider, Switch, useToast } from '@bound/ui';
import styles from './Component.module.css';

const FLAG_KEY = 'checkout-v2-pricing';

type RuleId = 'staff' | 'beta' | 'enterprise';

const RULES: ReadonlyArray<{ id: RuleId; title: string; description: string; audience: string }> = [
  {
    id: 'staff',
    title: 'Internal Staff',
    description: 'Always sees checkout-v2-pricing, regardless of the rollout percentage.',
    audience: 'Users with a company email domain',
  },
  {
    id: 'beta',
    title: 'Beta Cohort',
    description: 'Opted-in beta users are included before the general rollout begins.',
    audience: 'About 2,400 opted-in users',
  },
  {
    id: 'enterprise',
    title: 'Enterprise Accounts',
    description: 'Enterprise accounts receive the new pricing only after this rule is enabled.',
    audience: 'Accounts on the Enterprise plan',
  },
];

function FlagIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M5 21V4m0 0h11l-2 4 2 4H5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function clamp(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)));
}

export default function Component() {
  const { toast } = useToast();
  const [rollout, setRollout] = useState(25);
  const [rules, setRules] = useState<Record<RuleId, boolean>>({
    staff: true,
    beta: true,
    enterprise: false,
  });
  const [openRules, setOpenRules] = useState<string[]>(['staff']);

  const status =
    rollout === 0
      ? { tone: 'danger' as const, label: 'Off' }
      : rollout === 100
        ? { tone: 'success' as const, label: 'Fully rolled out' }
        : { tone: 'info' as const, label: 'Rolling out' };

  const enabledCount = RULES.filter((rule) => rules[rule.id]).length;

  function setRule(id: RuleId, enabled: boolean) {
    setRules((current) => ({ ...current, [id]: enabled }));
    const rule = RULES.find((r) => r.id === id);
    toast({
      id: `rule-${id}`,
      title: `${rule?.title ?? 'Rule'} ${enabled ? 'enabled' : 'disabled'}`,
      tone: enabled ? 'success' : 'neutral',
    });
  }

  function handleKill() {
    setRollout(0);
    toast({
      id: 'kill-switch',
      title: 'Emergency kill switch activated',
      description: `${FLAG_KEY} rollout was set to 0%.`,
      tone: 'danger',
    });
  }

  return (
    <div className={styles.root}>
      <Card
        title="Rollout controls"
        description={`Flag: ${FLAG_KEY}`}
        headerAction={<Badge tone={status.tone}>{status.label}</Badge>}
      >
        <div className={styles.stack}>
          <div className={styles.rollout}>
            <Slider
              label="Rollout percentage"
              value={rollout}
              onValueChange={(value) => setRollout(clamp(value))}
              min={0}
              max={100}
              step={1}
              formatValue={(value) => `${value}%`}
            />
            <div className={styles.numeric}>
              <NumberField
                label="Exact percentage"
                value={rollout}
                onValueChange={(value) => {
                  if (value !== null) setRollout(clamp(value));
                }}
                min={0}
                max={100}
                step={1}
              />
            </div>
          </div>

          <section className={styles.rules} aria-label="Targeting rules">
            <div className={styles.rulesHeader}>
              <FlagIcon />
              <span>
                Targeting rules ({enabledCount} of {RULES.length} enabled)
              </span>
            </div>
            <Accordion
              multiple
              headingLevel={4}
              value={openRules}
              onValueChange={setOpenRules}
              items={RULES.map((rule) => ({
                value: rule.id,
                title: rule.title,
                content: (
                  <div className={styles.ruleBody}>
                    <p className={styles.ruleText}>{rule.description}</p>
                    <p className={styles.ruleMeta}>{rule.audience}</p>
                    <Switch
                      label={`Enable ${rule.title} rule`}
                      checked={rules[rule.id]}
                      onCheckedChange={(checked) => setRule(rule.id, checked)}
                    />
                  </div>
                ),
              }))}
            />
          </section>

          <div className={styles.danger}>
            <p className={styles.dangerText}>
              Need to stop the rollout immediately? The kill switch sets the percentage to 0% for everyone outside enabled
              rules review.
            </p>
            <AlertDialog
              title="Set rollout to 0%?"
              description={`This immediately turns off ${FLAG_KEY} for all users. Your targeting rules are kept and you can raise the rollout again later.`}
              confirmLabel="Set rollout to 0%"
              cancelLabel="Cancel"
              onConfirm={handleKill}
              trigger="Emergency Kill Switch"
              triggerVariant="destructive"
            />
          </div>
        </div>
      </Card>
    </div>
  );
}
