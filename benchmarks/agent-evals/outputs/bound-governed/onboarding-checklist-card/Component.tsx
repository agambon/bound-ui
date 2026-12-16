import { useState } from 'react';
import { Accordion, Badge, Button, Card, Checkbox, Progress, Tooltip, useToast } from '@bound/ui';
import styles from './Component.module.css';

type Step = {
  value: string;
  label: string;
  instructions: string;
};

const STEPS: readonly Step[] = [
  {
    value: 'profile',
    label: 'Create your team profile',
    instructions:
      'Open Team settings, add a team name and logo, and choose the time zone your team works in.',
  },
  {
    value: 'invite',
    label: 'Invite teammates',
    instructions:
      'Go to Members, enter up to 20 email addresses, and pick a role for each person. Invitations expire after 7 days.',
  },
  {
    value: 'sso',
    label: 'Configure SSO',
    instructions:
      'Under Security, choose your identity provider, paste the metadata URL, then test the connection with an admin account before enforcing it.',
  },
  {
    value: 'integrations',
    label: 'Connect your first integration',
    instructions:
      'Open Integrations, select a tool such as your repository host or chat app, and approve the requested permissions.',
  },
];

function InfoIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M12 11v5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="12" cy="7.75" r="1.25" fill="currentColor" />
    </svg>
  );
}

export default function Component() {
  const { toast } = useToast();
  const [done, setDone] = useState<Record<string, boolean>>({ profile: true });
  const [open, setOpen] = useState<string[]>(['invite']);

  const completed = STEPS.filter((s) => done[s.value]).length;
  const percent = Math.round((completed / STEPS.length) * 100);
  const allDone = completed === STEPS.length;

  function toggle(step: Step, checked: boolean) {
    setDone((prev) => ({ ...prev, [step.value]: checked }));
    if (checked) {
      const nowDone = completed + 1;
      toast({
        id: 'onboarding-step',
        title: nowDone === STEPS.length ? 'Setup complete' : 'Step completed',
        description: step.label,
        tone: 'success',
      });
    }
  }

  function handleContinue() {
    const next = STEPS.find((s) => !done[s.value]);
    if (!next) {
      toast({ id: 'onboarding-continue', title: 'All setup steps are done', tone: 'success' });
      return;
    }
    setOpen([next.value]);
    toast({
      id: 'onboarding-continue',
      title: 'Next up',
      description: next.label,
      tone: 'info',
    });
  }

  return (
    <div className={styles.wrapper}>
      <Card
        title="Team onboarding"
        description="Finish these steps to get your team up and running."
        headerAction={
          <Badge tone={allDone ? 'success' : 'info'}>
            {completed} of {STEPS.length} done
          </Badge>
        }
        footer={
          <Button variant="primary" onClick={handleContinue}>
            {allDone ? 'Review setup' : 'Continue setup'}
          </Button>
        }
      >
        <div className={styles.stack}>
          <Progress
            label="Setup progress"
            value={percent}
            tone={allDone ? 'success' : 'default'}
          />

          <ul className={styles.list} aria-label="Setup tasks">
            {STEPS.map((step) => {
              const isDone = Boolean(done[step.value]);
              return (
                <li key={step.value} className={styles.row}>
                  <div className={styles.rowMain}>
                    <Checkbox
                      label={step.label}
                      checked={isDone}
                      onCheckedChange={(checked) => toggle(step, checked)}
                    />
                    {step.value === 'sso' ? (
                      <Tooltip content="Single sign-on lets your team log in with your company identity provider.">
                        <span className={styles.info}>
                          <InfoIcon />
                          <span className={styles.visuallyHidden}>About SSO configuration</span>
                        </span>
                      </Tooltip>
                    ) : null}
                  </div>
                  <Badge tone={isDone ? 'success' : 'warning'}>{isDone ? 'Complete' : 'Pending'}</Badge>
                </li>
              );
            })}
          </ul>

          <Accordion
            headingLevel={3}
            value={open}
            onValueChange={setOpen}
            items={STEPS.map((step) => ({
              value: step.value,
              title: `How to: ${step.label}`,
              content: step.instructions,
            }))}
          />
        </div>
      </Card>
    </div>
  );
}
