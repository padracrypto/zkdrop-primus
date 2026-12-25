export type TaskKey = 'X_ACCOUNT_OWNERSHIP' | 'BYBIT_SPOT_VOLUME' | 'GOOGLE_BUILDER' | 'OPEN_DEMO';

/**
 * What the on-chain rule pins. Copy these VERBATIM from a real attestation
 * (see "Calibration" in the README). Do not guess them: any difference makes mint revert.
 */
export type CalibratedRule = {
  url: string;
  method: string;
  body: string;
  responses: { keyName: string; parseType: string; parsePath: string }[];
  /** `attConditions` string as it appears in the attestation; use __THRESHOLD__ for the value. */
  attConditions: string;
  /** Threshold tasks only: data item name used in the request condition. */
  conditionField?: string;
  /** Threshold tasks only: exact `data` string of a PASSING proof. */
  passingData?: string;
};

/** The JSON printed by "Run calibration proof" on /create. Paste it as is. */
export type CalibrationOutput = {
  url: string;
  method: string;
  body: string;
  responses: CalibratedRule['responses'];
  attConditions: string;
  data?: string;
  additionParams?: string;
  timestamp?: number | string;
};

const toRule = (o: CalibrationOutput, jsonPath: string): CalibratedRule => {
  if (!o.responses.some((r) => r.parsePath === jsonPath)) {
    throw new Error(`Calibration has no response with parsePath ${jsonPath}`);
  }
  if (o.timestamp !== undefined && String(o.timestamp).length !== 13) {
    throw new Error('Attestation timestamp is not in milliseconds; GatedDrop assumes it is');
  }
  return {
    url: o.url,
    method: o.method,
    body: o.body,
    responses: o.responses.map(({ keyName, parseType, parsePath }) => ({ keyName, parseType, parsePath })),
    attConditions: o.attConditions,
  };
};

/** X ownership. Delete `data` before pasting: it holds your account name and is not used. */
export const ownershipRule = (o: CalibrationOutput): CalibratedRule => toRule(o, JSON_PATHS.X_ACCOUNT_OWNERSHIP);

/** Google ownership. Delete `data` before pasting, as for X. */
export const googleRule = (o: CalibrationOutput): CalibratedRule => toRule(o, JSON_PATHS.GOOGLE_BUILDER);

/**
 * Bybit volume. Paste the output of a PASSING conditional run, plus the field name and the
 * threshold you used. Use a distinctive threshold (e.g. "1.2345") so it can be located.
 */
export const thresholdRule = (
  o: CalibrationOutput,
  { conditionField, threshold }: { conditionField: string; threshold: string },
): CalibratedRule => {
  const parts = o.attConditions.split(threshold);
  if (!threshold || parts.length !== 2) throw new Error('Threshold must appear exactly once in attConditions');
  if (!o.data) throw new Error('A passing proof\'s data is required');
  return {
    ...toRule(o, JSON_PATHS.BYBIT_SPOT_VOLUME),
    attConditions: parts.join('__THRESHOLD__'),
    conditionField,
    passingData: o.data,
  };
};

export type Task = {
  key: TaskKey;
  label: string;
  /** Shown under the label in the gating options on /create. */
  subtitle?: string;
  templateId: string;
  jsonPath: string;
  requiresThreshold?: boolean;
  /** `demo`: no proof and no mintable rule; the claim is only simulated. */
  mode: 'live' | 'demo';
  rule: CalibratedRule | null;
  /** External error that currently prevents calibration. */
  blockedBy?: string;
};

const JSON_PATHS = {
  X_ACCOUNT_OWNERSHIP: '$.screen_name',
  BYBIT_SPOT_VOLUME: '$.result.vip_info.spot_txn_volum',
  GOOGLE_BUILDER: '$[1]',
} as const;

// Calibration: replace `null` below with one of these (see README).
//   rule: ownershipRule({ ...pasted JSON }),
//   rule: googleRule({ ...pasted JSON }),
//   rule: thresholdRule({ ...pasted JSON }, { conditionField: '...', threshold: '1.2345' }),
export const TASKS: readonly Task[] = [
  {
    key: 'X_ACCOUNT_OWNERSHIP',
    label: 'X account ownership',
    templateId: '2e3160ae-8b1e-45e3-8c59-426366278b9d',
    jsonPath: JSON_PATHS.X_ACCOUNT_OWNERSHIP,
    mode: 'live',
    rule: null,
    blockedBy: 'Primus 00013',
  },
  {
    key: 'BYBIT_SPOT_VOLUME',
    label: 'Bybit spot volume',
    templateId: '47be447c-c346-4b99-a837-5954a26c517d',
    jsonPath: JSON_PATHS.BYBIT_SPOT_VOLUME,
    requiresThreshold: true,
    mode: 'live',
    rule: null,
    blockedBy: 'Primus 00013',
  },
  {
    key: 'GOOGLE_BUILDER',
    label: 'Google Account Ownership',
    subtitle: 'Google Developer — verify Google account ownership',
    templateId: '77a68f69-69bc-4247-a44e-b503c6379769',
    jsonPath: JSON_PATHS.GOOGLE_BUILDER,
    mode: 'live',
    rule: googleRule({
      url: 'https://developers.google.com/_d/profile/user',
      method: 'POST',
      body: '',
      responses: [{ keyName: '1', parseType: '', parsePath: '$[1]' }],
      attConditions: '[{"op":"REVEAL_STRING","field":"$[1]","reveal_id":"1"}]',
      additionParams: '{"algorithmType":"proxytls"}',
      timestamp: 1798242040256,
    }),
  },
  {
    key: 'OPEN_DEMO',
    label: 'Demo (no gate)',
    templateId: '',
    jsonPath: '',
    mode: 'demo',
    rule: null,
  },
];

export const findTask = (key: string) => TASKS.find((t) => t.key === key);
