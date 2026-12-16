import { useState } from 'react';
import { Alert, Badge, Button, Card, Skeleton, ToggleGroup, useToast } from '@bound/ui';
import styles from './Component.module.css';

type ViewState = 'loaded' | 'loading' | 'empty' | 'error';
type Tone = 'success' | 'warning' | 'danger';

interface Service {
  id: string;
  name: string;
  description: string;
  status: string;
  tone: Tone;
  region: string;
}

const VIEW_OPTIONS = [
  { value: 'loaded', label: 'Loaded' },
  { value: 'loading', label: 'Loading' },
  { value: 'empty', label: 'Empty' },
  { value: 'error', label: 'Error' },
] as const;

const SERVICES: readonly Service[] = [
  {
    id: 'api-gateway',
    name: 'API Gateway',
    description: 'Routes and authenticates all public API traffic.',
    status: 'Healthy',
    tone: 'success',
    region: 'US East (Virginia)',
  },
  {
    id: 'billing-worker',
    name: 'Billing Worker',
    description: 'Processes invoices and payment webhooks.',
    status: 'Degraded',
    tone: 'warning',
    region: 'EU West (Ireland)',
  },
  {
    id: 'media-processor',
    name: 'Media Processor',
    description: 'Transcodes uploaded images and video.',
    status: 'Offline',
    tone: 'danger',
    region: 'Asia Pacific (Tokyo)',
  },
];

function PinIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="10" r="2.5" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 5v14M5 12h14"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function isViewState(value: string): value is ViewState {
  return VIEW_OPTIONS.some((option) => option.value === value);
}

export default function Component() {
  const [view, setView] = useState<ViewState>('loaded');
  const { toast } = useToast();

  function handleViewChange(value: string) {
    if (isViewState(value)) setView(value);
  }

  function handleCreate() {
    toast({
      id: 'create-service',
      title: 'Service creation started',
      description: 'Your new service is being provisioned.',
      tone: 'success',
    });
  }

  return (
    <div className={styles.panel}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <h2 className={styles.title}>Service catalog</h2>
          <p className={styles.subtitle}>Browse the services running across your regions.</p>
        </div>
        <ToggleGroup
          label="View state"
          options={VIEW_OPTIONS}
          value={view}
          onValueChange={handleViewChange}
          size="sm"
        />
      </div>

      {view === 'loaded' && (
        <ul className={styles.grid} aria-label="Services">
          {SERVICES.map((service) => (
            <li key={service.id} className={styles.item}>
              <Card
                title={service.name}
                headingLevel={3}
                description={service.description}
                headerAction={<Badge tone={service.tone}>{service.status}</Badge>}
              >
                <p className={styles.region}>
                  <PinIcon />
                  <span>{service.region}</span>
                </p>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {view === 'loading' && (
        <div className={styles.grid} aria-busy="true">
          <Skeleton shape="text" size="sm" width="quarter" label="Loading services" />
          {[0, 1, 2].map((index) => (
            <Card key={index}>
              <div className={styles.skeletonStack}>
                <Skeleton shape="text" size="lg" width="half" />
                <Skeleton shape="text" size="sm" lines={2} />
                <Skeleton shape="text" size="sm" width="quarter" />
              </div>
            </Card>
          ))}
        </div>
      )}

      {view === 'empty' && (
        <Card surface="subtle" title="No services yet" headingLevel={3}>
          <div className={styles.empty}>
            <p className={styles.emptyText}>
              Create your first service to see it listed here with its status and region.
            </p>
            <Button variant="primary" onClick={handleCreate}>
              <PlusIcon />
              Create Service
            </Button>
          </div>
        </Card>
      )}

      {view === 'error' && (
        <Alert tone="danger" title="Services could not be loaded.">
          <div className={styles.errorBody}>
            <span>Check your connection, then try again.</span>
            <Button onClick={() => setView('loaded')}>Retry</Button>
          </div>
        </Alert>
      )}
    </div>
  );
}
