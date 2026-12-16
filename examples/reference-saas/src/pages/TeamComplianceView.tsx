import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  Alert,
  Button,
  Card,
  Field,
  FileUpload,
  Input,
  MultiSelect,
  useToast,
  type FileUploadItem,
} from '@boundui/ui';
import { REVIEWER_OPTIONS } from '../data/saas-data';
import styles from '../styles/app.module.css';

const PacketSchema = z.object({
  title: z.string().trim().min(3, 'Enter a packet name of at least 3 characters.'),
  ownerEmail: z.string().trim().email('Enter a valid work email address.'),
  reviewers: z.array(z.string()).min(1, 'Select at least one reviewer team.'),
});

type PacketValues = z.infer<typeof PacketSchema>;

export function TeamComplianceView() {
  const { toast } = useToast();
  const [files, setFiles] = useState<readonly FileUploadItem[]>([
    { id: 'doc-1', name: 'q2-soc2-summary.pdf', size: 312_400, progress: 100, status: 'complete' },
  ]);
  const [submittedNote, setSubmittedNote] = useState<string | null>(null);

  const { control, handleSubmit, setError, clearErrors } = useForm<PacketValues>({
    defaultValues: {
      title: 'Q2 Enterprise Audit Packet',
      ownerEmail: 'ops@northstar.dev',
      reviewers: ['finance', 'security'],
    },
  });

  const onSubmit = handleSubmit((raw) => {
    clearErrors();
    const parsed = PacketSchema.safeParse(raw);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === 'title' || field === 'ownerEmail' || field === 'reviewers') {
          setError(field, { message: issue.message });
        }
      }
      return;
    }
    setSubmittedNote(
      `Published "${parsed.data.title}" to ${parsed.data.reviewers.length} reviewer teams with ${files.length} attachment(s).`,
    );
    toast({
      title: 'Compliance packet queued',
      description: `Notified ${parsed.data.reviewers.join(', ')}.`,
      tone: 'success',
    });
  });

  return (
    <div className={styles.stack}>
      <header className={styles.pageHeader}>
        <div className={styles.pageHeading}>
          <h1 className={styles.pageTitle}>Team &amp; compliance</h1>
          <p className={styles.pageLead}>
            Prepare quarterly audit packets, assign reviewer teams, and attach supporting evidence.
          </p>
        </div>
      </header>

      {submittedNote ? (
        <Alert tone="success" title="Packet published">
          {submittedNote}
        </Alert>
      ) : null}

      <div className={styles.formCard}>
        <Card surface="elevated" padding="lg">
          <form className={styles.stack} onSubmit={onSubmit} noValidate>
            <Controller
              name="title"
              control={control}
              render={({ field, fieldState }) => (
                <Field error={fieldState.error?.message} required>
                  <Input
                    label="Audit packet title"
                    name={field.name}
                    value={field.value}
                    onValueChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                </Field>
              )}
            />

            <Controller
              name="ownerEmail"
              control={control}
              render={({ field, fieldState }) => (
                <Field
                  description="Sign-off alerts go to this owner."
                  error={fieldState.error?.message}
                  required
                >
                  <Input
                    label="Compliance owner email"
                    type="email"
                    autoComplete="email"
                    name={field.name}
                    value={field.value}
                    onValueChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                </Field>
              )}
            />

            <Controller
              name="reviewers"
              control={control}
              render={({ field, fieldState }) => (
                <Field
                  description="All selected teams must approve before release."
                  error={fieldState.error?.message}
                  required
                >
                  <MultiSelect
                    label="Reviewer teams"
                    options={REVIEWER_OPTIONS}
                    value={field.value}
                    onValueChange={field.onChange}
                    maxVisibleTags={3}
                    name={field.name}
                  />
                </Field>
              )}
            />

            <Field description="PDF or CSV evidence files up to 5 MB each.">
              <FileUpload
                label="Evidence attachments"
                accept=".pdf,.csv"
                multiple
                maxSizeBytes={5 * 1024 * 1024}
                maxFiles={4}
                files={files}
                onFilesAdded={(added) => {
                  setFiles((prev) => [
                    ...prev,
                    ...added.map((file, idx) => ({
                      id: `${file.name}-${Date.now()}-${idx}`,
                      name: file.name,
                      size: file.size,
                      progress: 100,
                      status: 'complete' as const,
                    })),
                  ]);
                }}
                onFileRemove={(id) => setFiles((prev) => prev.filter((item) => item.id !== id))}
              />
            </Field>

            <div className={styles.actions}>
              <Button type="submit" name="intent" value="publish" variant="primary">
                Publish packet
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
