import { useState } from 'react';
import { Button, Card, Fieldset, RadioGroup, Select, Separator, Switch, useToast } from '@bound/ui';
import styles from './Component.module.css';

const QUIET_HOURS = [
  { value: 'off', label: 'Off' },
  { value: 'weeknights', label: 'Weeknights 22:00 to 07:00' },
  { value: 'weekends', label: 'Weekends' },
] as const;

const DIGEST = [
  { value: 'immediate', label: 'Immediate' },
  { value: 'hourly', label: 'Hourly' },
  { value: 'daily', label: 'Daily' },
] as const;

export default function Component() {
  const { toast } = useToast();
  const [email, setEmail] = useState(true);
  const [slack, setSlack] = useState(true);
  const [pager, setPager] = useState(false);
  const [sms, setSms] = useState(false);
  const [quiet, setQuiet] = useState('off');
  const [digest, setDigest] = useState('immediate');
  const [saving, setSaving] = useState(false);

  const handleSave = () => {
    setSaving(true);
    window.setTimeout(() => {
      setSaving(false);
      toast({
        id: 'alert-routing-saved',
        title: 'Preferences saved',
        description: 'Your alert routing preferences were updated.',
        tone: 'success',
      });
    }, 600);
  };

  return (
    <div className={styles.root}>
      <Card title="Alert routing preferences" description="Choose where alerts go and when they are delivered.">
        <div className={styles.body}>
          <Fieldset legend="Channels">
            <div className={styles.stack}>
              <Switch label="Email" checked={email} onCheckedChange={setEmail} />
              <Switch label="Slack" checked={slack} onCheckedChange={setSlack} />
              <Switch label="Pager" checked={pager} onCheckedChange={setPager} />
              <Switch label="SMS" checked={sms} onCheckedChange={setSms} />
            </div>
          </Fieldset>
          <RadioGroup label="Quiet hours" name="quiet-hours" options={QUIET_HOURS} value={quiet} onValueChange={setQuiet} />
          <Select label="Digest frequency" options={DIGEST} value={digest} onValueChange={setDigest} />
          <Separator />
          <div className={styles.footer}>
            <Button variant="primary" loading={saving} onClick={handleSave}>
              Save Preferences
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
